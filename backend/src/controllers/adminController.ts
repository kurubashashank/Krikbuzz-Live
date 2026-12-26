import { NextFunction, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { AuthenticatedRequest } from '../middleware/auth';
import { AdminAuditLog } from '../models/AdminAuditLog';
import {
  AdminPlayer,
  AdminSeries,
  AdminTeam,
  StandingsOverride,
} from '../models/AdminCatalog';
import { getOrCreateAppSettings } from '../models/AppSettings';
import { Ball } from '../models/Ball';
import { ChatMessage } from '../models/ChatMessage';
import { Match } from '../models/Match';
import { Prediction } from '../models/Prediction';
import { User } from '../models/User';
import { calculatePredictionPoints } from '../services/predictionService';
import { simulatorService } from '../services/simulatorService';
import {
  getFormatStandingsData,
  getSeriesCatalogData,
} from '../services/standingsAndSeriesService';
import { FRANCHISE_ROSTERS } from '../services/teamRosters';
import { wsManager } from '../services/wsManager';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../utils/errors';

async function recordAudit(
  req: AuthenticatedRequest,
  action: string,
  targetType: string,
  targetId: string,
  summary: string,
  before: unknown = null,
  after: unknown = null
): Promise<void> {
  await AdminAuditLog.create({
    adminId: req.user!._id,
    adminEmail: req.user!.email,
    adminName: req.user!.name,
    action,
    targetType,
    targetId,
    summary,
    before,
    after,
  });
}

// 1. Dashboard Overview
export async function getAdminDashboard(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [
      liveCount,
      upcomingCount,
      completedCount,
      deletedCount,
      totalUsers,
      predictionsToday,
      totalChatMessages,
      recentAuditLogs,
      settings,
    ] = await Promise.all([
      Match.countDocuments({ isDeleted: { $ne: true }, status: { $in: ['live', 'innings_break'] } }),
      Match.countDocuments({ isDeleted: { $ne: true }, status: 'upcoming' }),
      Match.countDocuments({ isDeleted: { $ne: true }, status: { $in: ['completed', 'abandoned'] } }),
      Match.countDocuments({ isDeleted: true }),
      User.countDocuments({}),
      Prediction.countDocuments({ createdAt: { $gte: startOfDay } }),
      ChatMessage.countDocuments({}),
      AdminAuditLog.find().sort({ timestamp: -1 }).limit(10).lean(),
      getOrCreateAppSettings(),
    ]);

    res.status(200).json({
      stats: {
        matches: {
          live: liveCount,
          upcoming: upcomingCount,
          completed: completedCount,
          deleted: deletedCount,
          total: liveCount + upcomingCount + completedCount,
        },
        users: totalUsers,
        predictionsToday,
        chatMessages: totalChatMessages,
        simulatorRunning: simulatorService.isRunning(),
        simulatorIntervalMs: simulatorService.getIntervalMs(),
        wsConnectedClients: wsManager.getConnectedCount(),
        featuredMatchId: settings.featuredMatchId,
      },
      recentAuditLogs,
    });
  } catch (err) {
    next(err);
  }
}

// 2. Match Management
export async function listAdminMatches(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const includeDeleted = req.query.includeDeleted === 'true';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const format = typeof req.query.format === 'string' ? req.query.format : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const filter: Record<string, unknown> = includeDeleted
      ? { isDeleted: true }
      : { isDeleted: { $ne: true } };
    if (status && status !== 'all') filter.status = status;
    if (format && format !== 'all') filter.format = format;
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { title: { $regex: escaped, $options: 'i' } },
        { matchId: { $regex: escaped, $options: 'i' } },
        { venue: { $regex: escaped, $options: 'i' } },
        { city: { $regex: escaped, $options: 'i' } },
        { seriesName: { $regex: escaped, $options: 'i' } },
        { status: { $regex: escaped, $options: 'i' } },
        { 'teams.name': { $regex: escaped, $options: 'i' } },
        { 'teams.shortName': { $regex: escaped, $options: 'i' } },
      ];
    }

    const matches = await Match.find(filter).sort({ featured: -1, createdAt: -1 }).lean();
    res.status(200).json({ matches });
  } catch (err) {
    next(err);
  }
}

const createMatchSchema = z.object({
  matchId: z.string().min(2).max(60).optional(),
  title: z.string().min(3).max(140).optional(),
  format: z.enum(['T20', 'ODI', 'TEST']).default('T20'),
  matchCategory: z.enum(['International', 'League', 'Domestic', 'Women']).default('League'),
  seriesName: z.string().max(120).optional(),
  venue: z.string().min(2).max(140).default('M. Chinnaswamy Stadium'),
  city: z.string().max(80).default('Bengaluru'),
  scheduledAt: z.string().optional(),
  status: z.enum(['upcoming', 'live', 'innings_break', 'completed', 'abandoned']).default('live'),
  tossWinner: z.string().max(80).optional(),
  tossDecision: z.enum(['bat', 'bowl', '']).optional(),
  umpires: z.array(z.string()).optional(),
  matchReferee: z.string().max(80).optional(),
  team1Name: z.string().min(2).max(80),
  team1Short: z.string().min(2).max(8),
  team1Color: z.string().default('#EF4444'),
  team1Players: z.array(z.string()).optional(),
  team2Name: z.string().min(2).max(80),
  team2Short: z.string().min(2).max(8),
  team2Color: z.string().default('#3B82F6'),
  team2Players: z.array(z.string()).optional(),
});

export async function createAdminMatch(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = createMatchSchema.parse(req.body);
    const slug = (
      body.matchId ||
      `${body.team1Short.toLowerCase()}-${body.team2Short.toLowerCase()}-${Date.now().toString(36)}`
    )
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-');

    const exists = await Match.exists({ matchId: slug });
    if (exists) {
      throw new ConflictError(`Match ID "${slug}" already exists`);
    }

    const defaultT1 = FRANCHISE_ROSTERS[body.team1Short.toUpperCase()]?.squad.slice(0, 11).map((p) => p.name) ||
      Array.from({ length: 11 }, (_, i) => `${body.team1Short.toUpperCase()} Player ${i + 1}`);
    const defaultT2 = FRANCHISE_ROSTERS[body.team2Short.toUpperCase()]?.squad.slice(0, 11).map((p) => p.name) ||
      Array.from({ length: 11 }, (_, i) => `${body.team2Short.toUpperCase()} Player ${i + 1}`);

    const t1Players = body.team1Players && body.team1Players.length >= 2 ? body.team1Players : defaultT1;
    const t2Players = body.team2Players && body.team2Players.length >= 2 ? body.team2Players : defaultT2;
    const totalOvers = body.format === 'ODI' ? 50 : body.format === 'TEST' ? 90 : 20;
    const maxInnings = body.format === 'TEST' ? 4 : 2;

    const created = await Match.create({
      matchId: slug,
      title: body.title || `${body.team1Name} vs ${body.team2Name}`,
      format: body.format,
      matchCategory: body.matchCategory,
      seriesName: body.seriesName || '',
      venue: body.city ? `${body.venue}, ${body.city}` : body.venue,
      city: body.city,
      scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : new Date(),
      tossWinner: body.tossWinner || '',
      tossDecision: body.tossDecision || '',
      umpires: body.umpires || [],
      matchReferee: body.matchReferee || '',
      totalOvers,
      maxInnings,
      status: body.status,
      teams: [
        {
          name: body.team1Name,
          shortName: body.team1Short.toUpperCase(),
          color: body.team1Color,
          players: t1Players,
          bowlingOrder: t1Players.slice(-5),
        },
        {
          name: body.team2Name,
          shortName: body.team2Short.toUpperCase(),
          color: body.team2Color,
          players: t2Players,
          bowlingOrder: t2Players.slice(-5),
        },
      ],
      striker: t1Players[0],
      nonStriker: t1Players[1],
      bowler: t2Players[t2Players.length - 1],
      partnership: {
        runs: 0,
        balls: 0,
        batsman1: t1Players[0],
        batsman2: t1Players[1],
      },
      batsmanStats: [
        { name: t1Players[0], runs: 0, balls: 0, fours: 0, sixes: 0, out: false },
        { name: t1Players[1], runs: 0, balls: 0, fours: 0, sixes: 0, out: false },
      ],
      bowlerStats: [{ name: t2Players[t2Players.length - 1], legalBalls: 0, runs: 0, wickets: 0 }],
    });

    await recordAudit(
      req,
      'MATCH_CREATE',
      'Match',
      created.matchId,
      `Created match ${created.title} (${created.format})`,
      null,
      { matchId: created.matchId, title: created.title, format: created.format, status: created.status }
    );

    wsManager.broadcastGlobal({ type: 'match_created', data: created.toObject() });
    wsManager.broadcastGlobal({
      type: 'match_alert',
      subType: created.tossWinner ? 'toss_result' : 'match_start',
      matchId: created.matchId,
      title: created.title,
      message: created.tossWinner
        ? `Toss: ${created.tossWinner} won the toss and elected to ${created.tossDecision || 'bat'} (${created.title})`
        : `New Match: ${created.title} (${created.format})`,
    });
    res.status(201).json({ match: created });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminMatch(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const match = await Match.findOne({ matchId });
    if (!match) throw new NotFoundError('Match not found');

    const before = {
      venue: match.venue,
      status: match.status,
      resultText: match.resultText,
      playerOfTheMatch: match.playerOfTheMatch,
      statusBanner: match.statusBanner,
    };

    const allowed = z
      .object({
        title: z.string().min(3).max(140).optional(),
        venue: z.string().min(2).max(140).optional(),
        city: z.string().max(80).optional(),
        scheduledAt: z.string().optional(),
        status: z.enum(['upcoming', 'live', 'innings_break', 'completed', 'abandoned']).optional(),
        resultText: z.string().nullable().optional(),
        playerOfTheMatch: z.string().max(80).optional(),
        statusBanner: z.string().nullable().optional(),
        tossWinner: z.string().max(80).optional(),
        tossDecision: z.enum(['bat', 'bowl', '']).optional(),
        umpires: z.array(z.string()).optional(),
        matchReferee: z.string().max(80).optional(),
      })
      .parse(req.body);

    if (matchId === 'demo' && allowed.status && ['upcoming', 'abandoned'].includes(allowed.status)) {
      throw new ValidationError('The always-live demo match cannot be stopped or marked abandoned');
    }

    Object.assign(match, {
      ...allowed,
      scheduledAt: allowed.scheduledAt ? new Date(allowed.scheduledAt) : match.scheduledAt,
    });
    await match.save();

    await recordAudit(
      req,
      'MATCH_EDIT',
      'Match',
      matchId,
      `Updated match ${match.title}`,
      before,
      allowed
    );

    wsManager.broadcastEvent(matchId, { type: 'match_update', data: match.toObject() });
    if (allowed.tossWinner) {
      wsManager.broadcastGlobal({
        type: 'match_alert',
        subType: 'toss_result',
        matchId,
        title: match.title,
        message: `Toss: ${allowed.tossWinner} won the toss and chose to ${allowed.tossDecision || match.tossDecision || 'bat'}`,
      });
    } else if (allowed.status === 'completed' && match.resultText) {
      wsManager.broadcastGlobal({
        type: 'match_alert',
        subType: 'match_result',
        matchId,
        title: match.title,
        message: `Result: ${match.resultText}`,
      });
    }
    res.status(200).json({ match });
  } catch (err) {
    next(err);
  }
}

export async function softDeleteAdminMatch(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.id);
    if (matchId === 'demo') {
      throw new ValidationError('The permanent live demo match cannot be deleted');
    }

    const match = await Match.findOne({ matchId });
    if (!match) throw new NotFoundError('Match not found');

    match.isDeleted = true;
    match.deletedAt = new Date();
    await match.save();

    await recordAudit(
      req,
      'MATCH_DELETE',
      'Match',
      matchId,
      `Soft-deleted match ${match.title}`,
      { isDeleted: false },
      { isDeleted: true }
    );

    wsManager.broadcastGlobal({ type: 'match_deleted', matchId });
    res.status(200).json({ message: 'Match moved to trash', matchId });
  } catch (err) {
    next(err);
  }
}

export async function restoreAdminMatch(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const match = await Match.findOne({ matchId });
    if (!match) throw new NotFoundError('Match not found');

    match.isDeleted = false;
    match.deletedAt = null;
    await match.save();

    await recordAudit(req, 'MATCH_RESTORE', 'Match', matchId, `Restored match ${match.title}`);
    wsManager.broadcastGlobal({ type: 'match_created', data: match.toObject() });
    res.status(200).json({ match });
  } catch (err) {
    next(err);
  }
}

export async function permanentDeleteAdminMatch(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.id);
    if (matchId === 'demo') {
      throw new ValidationError('The permanent live demo match cannot be deleted');
    }
    const deleted = await Match.findOneAndDelete({ matchId });
    if (!deleted) throw new NotFoundError('Match not found');
    await Ball.deleteMany({ matchId });
    await recordAudit(req, 'MATCH_PERMANENT_DELETE', 'Match', matchId, `Permanently deleted ${deleted.title}`);
    wsManager.broadcastGlobal({ type: 'match_deleted', matchId });
    res.status(200).json({ message: 'Match permanently deleted', matchId });
  } catch (err) {
    next(err);
  }
}

export async function duplicateAdminMatch(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const source = await Match.findOne({ matchId }).lean();
    if (!source) throw new NotFoundError('Source match not found');

    const newMatchId = `${matchId}-copy-${Date.now().toString(36)}`;
    const copy = await Match.create({
      ...source,
      _id: undefined,
      matchId: newMatchId,
      title: `${source.title} (Copy)`,
      featured: false,
      isDeleted: false,
      deletedAt: null,
      lastSeq: 0,
      cycleNumber: 1,
      createdAt: new Date(),
    });

    await recordAudit(req, 'MATCH_DUPLICATE', 'Match', newMatchId, `Duplicated ${matchId} -> ${newMatchId}`);
    wsManager.broadcastGlobal({ type: 'match_created', data: copy.toObject() });
    res.status(201).json({ match: copy });
  } catch (err) {
    next(err);
  }
}

export async function featureAdminMatch(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const match = await Match.findOne({ matchId, isDeleted: { $ne: true } });
    if (!match) throw new NotFoundError('Match not found');

    await Match.updateMany({}, { $set: { featured: false } });
    match.featured = true;
    await match.save();

    const settings = await getOrCreateAppSettings();
    settings.featuredMatchId = matchId;
    settings.updatedAt = new Date();
    await settings.save();

    await recordAudit(req, 'MATCH_FEATURE', 'Match', matchId, `Pinned ${match.title} to homepage hero`);
    wsManager.broadcastGlobal({ type: 'settings_updated', featuredMatchId: matchId });
    res.status(200).json({ match, featuredMatchId: matchId });
  } catch (err) {
    next(err);
  }
}

// 3. Live Scoring Control
const liveControlSchema = z.object({
  action: z.enum([
    'start_simulator',
    'pause',
    'resume',
    'reset',
    'next_ball',
    'force_outcome',
    'undo_last_ball',
    'edit_score',
    'change_players',
    'end_innings',
    'declare_result',
    'set_target',
    'set_banner',
  ]),
  outcome: z.enum(['0', '1', '2', '3', '4', '6', 'wicket', 'wide', 'no_ball']).optional(),
  score: z.number().int().min(0).optional(),
  wickets: z.number().int().min(0).max(10).optional(),
  overs: z.number().min(0).max(90).optional(),
  reason: z.string().max(200).optional(),
  striker: z.string().optional(),
  nonStriker: z.string().optional(),
  bowler: z.string().optional(),
  resultText: z.string().max(160).optional(),
  target: z.number().int().min(1).nullable().optional(),
  statusBanner: z.string().max(160).nullable().optional(),
});

export async function controlLiveMatch(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const body = liveControlSchema.parse(req.body);
    const match = await Match.findOne({ matchId });
    if (!match) throw new NotFoundError('Match not found');

    const before = {
      score: match.currentScore,
      wickets: match.currentWickets,
      legalBalls: match.legalBalls,
      status: match.status,
      target: match.target,
    };

    if (body.action === 'start_simulator') {
      simulatorService.start();
      match.simulatorPaused = false;
      await match.save();
    } else if (body.action === 'pause') {
      if (matchId === 'demo') {
        // Temporary pause is allowed only briefly via simulate, but permanent stop is blocked; we keep simulator running on demo
        match.simulatorPaused = true;
        await match.save();
      } else {
        match.simulatorPaused = true;
        await match.save();
      }
    } else if (body.action === 'resume') {
      match.simulatorPaused = false;
      await match.save();
    } else if (body.action === 'reset') {
      await simulatorService.resetMatch(matchId);
    } else if (body.action === 'next_ball') {
      await simulatorService.tick(matchId);
    } else if (body.action === 'force_outcome') {
      const map: Record<string, Parameters<typeof simulatorService.tick>[1]> = {
        '0': { batRuns: 0, extras: 0, extraType: null, wicket: false, wicketType: null },
        '1': { batRuns: 1, extras: 0, extraType: null, wicket: false, wicketType: null },
        '2': { batRuns: 2, extras: 0, extraType: null, wicket: false, wicketType: null },
        '3': { batRuns: 3, extras: 0, extraType: null, wicket: false, wicketType: null },
        '4': { batRuns: 4, extras: 0, extraType: null, wicket: false, wicketType: null },
        '6': { batRuns: 6, extras: 0, extraType: null, wicket: false, wicketType: null },
        wicket: { batRuns: 0, extras: 0, extraType: null, wicket: true, wicketType: 'caught' },
        wide: { batRuns: 0, extras: 1, extraType: 'wide', wicket: false, wicketType: null },
        no_ball: { batRuns: 1, extras: 1, extraType: 'no_ball', wicket: false, wicketType: null },
      };
      await simulatorService.tick(matchId, map[body.outcome || '0']);
    } else if (body.action === 'undo_last_ball') {
      const undone = await simulatorService.undoLastBall(matchId);
      if (!undone) throw new ValidationError('No ball to undo in current innings');
    } else if (body.action === 'edit_score') {
      if (typeof body.score === 'number') match.currentScore = body.score;
      if (typeof body.wickets === 'number') match.currentWickets = body.wickets;
      if (typeof body.overs === 'number') {
        const clampedOvers = match.format === 'T20' ? Math.min(body.overs, 20) : body.overs;
        match.legalBalls = Math.round(clampedOvers * 6);
        match.currentOver = Math.floor(match.legalBalls / 6);
      }
      await match.save();
    } else if (body.action === 'change_players') {
      if (body.striker) match.striker = body.striker;
      if (body.nonStriker) match.nonStriker = body.nonStriker;
      if (body.bowler) match.bowler = body.bowler;
      await match.save();
    } else if (body.action === 'end_innings') {
      if (match.innings < (match.maxInnings || 2)) {
        match.target = match.currentScore + 1;
        match.status = 'innings_break';
      } else {
        match.status = 'completed';
        match.resultText = match.resultText || 'Match Completed';
      }
      await match.save();
    } else if (body.action === 'declare_result') {
      if (matchId === 'demo') {
        throw new ValidationError('Cannot permanently declare result on the always-live demo match');
      }
      match.status = 'completed';
      match.resultText = body.resultText || 'Result declared by Match Admin';
      await match.save();
    } else if (body.action === 'set_target') {
      match.target = body.target ?? null;
      await match.save();
    } else if (body.action === 'set_banner') {
      match.statusBanner = body.statusBanner ?? null;
      await match.save();
    }

    const updated = await Match.findOne({ matchId }).lean();
    if (updated) {
      wsManager.broadcastEvent(matchId, { type: 'match_update', data: updated });
    }

    await recordAudit(
      req,
      `LIVE_${body.action.toUpperCase()}`,
      'Match',
      matchId,
      body.reason ? `${body.action} (${body.reason})` : `Executed ${body.action} on ${matchId}`,
      before,
      body
    );

    res.status(200).json({ match: updated });
  } catch (err) {
    next(err);
  }
}

// 4. Teams & Players CRUD + Squad Management
export async function listAdminTeams(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const dbTeams = await AdminTeam.find().sort({ shortName: 1 }).lean();
    const seeded = Object.entries(FRANCHISE_ROSTERS).map(([shortName, r]) => ({
      shortName,
      name: r.name,
      color: r.color,
      players: r.squad.map((p) => p.name),
      source: 'built-in',
    }));
    const mergedMap = new Map(seeded.map((t) => [t.shortName, t]));
    for (const t of dbTeams) {
      mergedMap.set(t.shortName, {
        shortName: t.shortName,
        name: t.name,
        color: t.color,
        players: t.players,
        source: 'admin',
      });
    }
    res.status(200).json({ teams: Array.from(mergedMap.values()) });
  } catch (err) {
    next(err);
  }
}

export async function upsertAdminTeam(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = z
      .object({
        shortName: z.string().min(2).max(8),
        name: z.string().min(2).max(80),
        color: z.string().min(3).max(20).default('#38BDF8'),
        logoText: z.string().max(10).optional(),
        city: z.string().max(60).optional(),
        players: z.array(z.string()).default([]),
      })
      .parse(req.body);

    const shortName = data.shortName.toUpperCase();
    const team = await AdminTeam.findOneAndUpdate(
      { shortName },
      { $set: { ...data, shortName, updatedAt: new Date() } },
      { upsert: true, new: true }
    );
    await recordAudit(req, 'TEAM_UPSERT', 'Team', shortName, `Saved team ${team.name} (${shortName})`);
    res.status(200).json({ team });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminTeam(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const shortName = String(req.params.shortName).toUpperCase();
    await AdminTeam.deleteOne({ shortName });
    await recordAudit(req, 'TEAM_DELETE', 'Team', shortName, `Deleted custom team ${shortName}`);
    res.status(200).json({ message: 'Team removed' });
  } catch (err) {
    next(err);
  }
}

export async function listAdminPlayers(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const players = await AdminPlayer.find().sort({ name: 1 }).lean();
    res.status(200).json({ players });
  } catch (err) {
    next(err);
  }
}

export async function upsertAdminPlayer(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = z
      .object({
        name: z.string().min(2).max(80),
        teamShortName: z.string().min(2).max(8),
        role: z.string().min(2).max(40).default('Batter'),
        battingStyle: z.string().max(60).default('Right-hand bat'),
        bowlingStyle: z.string().max(60).default('Right-arm medium'),
      })
      .parse(req.body);

    const player = await AdminPlayer.findOneAndUpdate(
      { name: data.name },
      { $set: { ...data, teamShortName: data.teamShortName.toUpperCase(), updatedAt: new Date() } },
      { upsert: true, new: true }
    );
    await recordAudit(req, 'PLAYER_UPSERT', 'Player', player.name, `Saved player ${player.name}`);
    res.status(200).json({ player });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminPlayer(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const name = decodeURIComponent(String(req.params.name));
    await AdminPlayer.deleteOne({ name });
    await recordAudit(req, 'PLAYER_DELETE', 'Player', name, `Deleted player ${name}`);
    res.status(200).json({ message: 'Player removed' });
  } catch (err) {
    next(err);
  }
}

export async function updateMatchSquads(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const body = z
      .object({
        team1Players: z.array(z.string()).min(2),
        team2Players: z.array(z.string()).min(2),
      })
      .parse(req.body);

    const match = await Match.findOne({ matchId });
    if (!match) throw new NotFoundError('Match not found');

    match.teams[0].players = body.team1Players;
    match.teams[1].players = body.team2Players;
    await match.save();

    await recordAudit(req, 'SQUAD_UPDATE', 'Match', matchId, `Updated playing XIs for ${match.title}`);
    wsManager.broadcastEvent(matchId, { type: 'match_update', data: match.toObject() });
    res.status(200).json({ match });
  } catch (err) {
    next(err);
  }
}

// 5. Series & Standings
export async function listAdminSeriesAndStandings(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const [catalog, customSeries, standings, overrides] = await Promise.all([
      getSeriesCatalogData(),
      AdminSeries.find().lean(),
      getFormatStandingsData(),
      StandingsOverride.find().lean(),
    ]);
    res.status(200).json({ series: catalog, customSeries, standings, overrides });
  } catch (err) {
    next(err);
  }
}

export async function upsertAdminSeries(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = z
      .object({
        seriesId: z.string().min(2).max(80),
        name: z.string().min(2).max(120),
        format: z.enum(['T20', 'ODI', 'TEST']).default('T20'),
        matchCategory: z.enum(['International', 'League', 'Domestic', 'Women']).default('League'),
        status: z.string().default('Ongoing'),
        seriesScore: z.string().default('0-0'),
        totalMatches: z.number().int().min(1).max(30).default(3),
      })
      .parse(req.body);

    const series = await AdminSeries.findOneAndUpdate(
      { seriesId: data.seriesId },
      { $set: { ...data, updatedAt: new Date() } },
      { upsert: true, new: true }
    );
    await recordAudit(req, 'SERIES_UPSERT', 'Series', series.seriesId, `Saved series ${series.name}`);
    res.status(200).json({ series });
  } catch (err) {
    next(err);
  }
}

export async function upsertAdminStandingOverride(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = z
      .object({
        format: z.enum(['T20', 'ODI', 'TEST']),
        shortName: z.string().min(2).max(8),
        team: z.string().min(2).max(80),
        matchCategory: z.enum(['International', 'League', 'Domestic', 'Women']).default('League'),
        color: z.string().default('#38BDF8'),
        played: z.number().int().min(0),
        won: z.number().int().min(0),
        lost: z.number().int().min(0),
        drawn: z.number().int().min(0).default(0),
        points: z.number().int().min(0),
        nrr: z.string().default('+0.000'),
      })
      .parse(req.body);

    const shortName = data.shortName.toUpperCase();
    const override = await StandingsOverride.findOneAndUpdate(
      { format: data.format, shortName },
      { $set: { ...data, shortName, updatedAt: new Date() } },
      { upsert: true, new: true }
    );
    await recordAudit(
      req,
      'STANDINGS_OVERRIDE',
      'Standings',
      `${data.format}:${shortName}`,
      `Updated ${data.format} standings for ${data.team}`
    );
    res.status(200).json({ override });
  } catch (err) {
    next(err);
  }
}

// 6. Commentary Management
export async function getAdminMatchCommentary(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const balls = await Ball.find({ matchId }).sort({ seq: -1 }).limit(60).lean();
    res.status(200).json({ balls });
  } catch (err) {
    next(err);
  }
}

export async function editAdminBallCommentary(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const ballId = String(req.params.ballId);
    const body = z
      .object({
        commentary: z.string().min(2).max(500),
      })
      .parse(req.body);

    const ball = await Ball.findById(ballId);
    if (!ball) throw new NotFoundError('Ball record not found');

    const before = ball.commentary;
    ball.commentary = body.commentary;
    await ball.save();

    await recordAudit(
      req,
      'COMMENTARY_EDIT',
      'Ball',
      ballId,
      `Edited commentary for seq ${ball.seq}`,
      before,
      body.commentary
    );
    wsManager.broadcastEvent(ball.matchId, {
      type: 'commentary',
      seq: ball.seq,
      data: { commentary: ball.commentary },
    });
    res.status(200).json({ ball });
  } catch (err) {
    next(err);
  }
}

// 7. Fan Chat Moderation
export async function listAdminChatMessages(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = typeof req.query.matchId === 'string' ? req.query.matchId : '';
    const filter = matchId && matchId !== 'all' ? { matchId } : {};
    const messages = await ChatMessage.find(filter).sort({ timestamp: -1 }).limit(100).lean();
    res.status(200).json({ messages });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminChatMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const messageId = String(req.params.messageId);
    const deleted = await ChatMessage.findByIdAndDelete(messageId);
    if (!deleted) throw new NotFoundError('Chat message not found');

    await recordAudit(
      req,
      'CHAT_DELETE_MESSAGE',
      'ChatMessage',
      messageId,
      `Deleted chat message by ${deleted.userName}`,
      deleted.text,
      null
    );
    wsManager.broadcastEvent(deleted.matchId, { type: 'chat_deleted', messageId });
    res.status(200).json({ message: 'Chat message deleted' });
  } catch (err) {
    next(err);
  }
}

export async function clearAdminMatchChat(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const result = await ChatMessage.deleteMany({ matchId });
    await recordAudit(
      req,
      'CHAT_CLEAR_MATCH',
      'Match',
      matchId,
      `Cleared ${result.deletedCount} chat messages for ${matchId}`
    );
    wsManager.broadcastEvent(matchId, { type: 'chat_cleared', matchId });
    res.status(200).json({ deletedCount: result.deletedCount });
  } catch (err) {
    next(err);
  }
}

export async function muteAdminUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = String(req.params.userId);
    const body = z.object({ minutes: z.number().int().min(0).max(10080) }).parse(req.body);

    const user = await User.findById(userId);
    if (!user) throw new NotFoundError('User not found');
    if (user.email === env.ADMIN_EMAIL.toLowerCase() || user.email === 'demo@krikbuzz.live') {
      throw new ValidationError('Cannot mute seeded admin or demo fan account');
    }

    user.chatMutedUntil = body.minutes > 0 ? new Date(Date.now() + body.minutes * 60_000) : null;
    await user.save();

    await recordAudit(
      req,
      body.minutes > 0 ? 'USER_CHAT_MUTE' : 'USER_CHAT_UNMUTE',
      'User',
      userId,
      `${body.minutes > 0 ? `Muted ${user.email} for ${body.minutes}m` : `Unmuted ${user.email}`}`
    );
    res.status(200).json({ userId, chatMutedUntil: user.chatMutedUntil });
  } catch (err) {
    next(err);
  }
}

// 8. Predictions & Leaderboard
export async function listAdminPredictions(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = typeof req.query.matchId === 'string' ? req.query.matchId : 'demo';
    const predictions = await Prediction.find({ matchId })
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.status(200).json({ predictions });
  } catch (err) {
    next(err);
  }
}

export async function voidOverPredictions(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = z
      .object({
        matchId: z.string(),
        innings: z.number().int().min(1).max(4),
        over: z.number().int().min(0),
      })
      .parse(req.body);

    const resDel = await Prediction.deleteMany(body);
    await recordAudit(
      req,
      'PREDICTIONS_VOID_OVER',
      'Prediction',
      `${body.matchId}:inn${body.innings}:ov${body.over}`,
      `Voided ${resDel.deletedCount} predictions for ${body.matchId} Inn ${body.innings} Over ${body.over + 1}`
    );
    res.status(200).json({ deletedCount: resDel.deletedCount });
  } catch (err) {
    next(err);
  }
}

export async function recalculateMatchPredictions(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.body?.matchId || 'demo');
    const scored = await Prediction.find({ matchId, status: 'scored', actualRuns: { $ne: null } });
    let updated = 0;
    for (const pred of scored) {
      const pts = calculatePredictionPoints(pred.bucket, pred.actualRuns ?? 0);
      if (pred.points !== pts) {
        pred.points = pts;
        await pred.save();
        updated++;
      }
    }
    await recordAudit(
      req,
      'PREDICTIONS_RECALCULATE',
      'Match',
      matchId,
      `Recalculated predictions for ${matchId} (${updated} updated)`
    );
    res.status(200).json({ updated });
  } catch (err) {
    next(err);
  }
}

export async function resetMatchLeaderboard(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.body?.matchId || 'demo');
    const result = await Prediction.deleteMany({ matchId });
    await recordAudit(
      req,
      'LEADERBOARD_RESET',
      'Match',
      matchId,
      `Reset leaderboard for ${matchId} (${result.deletedCount} predictions cleared)`
    );
    res.status(200).json({ deletedCount: result.deletedCount });
  } catch (err) {
    next(err);
  }
}

// 9. Users Management
export async function listAdminUsers(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const filter = q
      ? { $or: [{ name: { $regex: q, $options: 'i' } }, { email: { $regex: q, $options: 'i' } }] }
      : {};
    const users = await User.find(filter)
      .select('name email role disabled chatMutedUntil createdAt')
      .sort({ createdAt: -1 })
      .limit(150)
      .lean();
    res.status(200).json({ users });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = String(req.params.userId);
    const body = z
      .object({
        role: z.enum(['fan', 'admin']).optional(),
        disabled: z.boolean().optional(),
      })
      .parse(req.body);

    const user = await User.findById(userId);
    if (!user) throw new NotFoundError('User not found');

    const protectedEmail =
      user.email === env.ADMIN_EMAIL.toLowerCase() || user.email === 'demo@krikbuzz.live';
    if (protectedEmail) {
      throw new ValidationError('Cannot modify role or disable seeded admin/demo accounts');
    }

    const before = { role: user.role, disabled: user.disabled };
    if (body.role !== undefined) user.role = body.role;
    if (body.disabled !== undefined) user.disabled = body.disabled;
    await user.save();

    await recordAudit(
      req,
      'USER_UPDATE',
      'User',
      userId,
      `Updated user ${user.email}`,
      before,
      { role: user.role, disabled: user.disabled }
    );
    res.status(200).json({
      user: {
        _id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        disabled: user.disabled,
      },
    });
  } catch (err) {
    next(err);
  }
}

// 10. Notifications & Announcements
export async function sendAdminAnnouncement(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = z.object({ message: z.string().max(200) }).parse(req.body);
    const settings = await getOrCreateAppSettings();
    settings.announcementBanner = body.message.trim();
    settings.updatedAt = new Date();
    await settings.save();

    await recordAudit(
      req,
      'ANNOUNCEMENT_SET',
      'AppSettings',
      'global',
      body.message.trim() ? `Broadcast announcement: ${body.message.trim()}` : 'Cleared announcement banner'
    );
    wsManager.broadcastGlobal({
      type: 'announcement',
      announcementBanner: settings.announcementBanner,
    });
    res.status(200).json({ announcementBanner: settings.announcementBanner });
  } catch (err) {
    next(err);
  }
}

export async function triggerTestWicketNotification(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.body?.matchId || 'demo');
    const match = await Match.findOne({ matchId }).lean();
    if (!match) throw new NotFoundError('Match not found');

    const payload = {
      type: 'wicket_alert',
      matchId,
      batsman: match.striker || 'Batter',
      score: `${match.currentScore}/${match.currentWickets}`,
      message: `Wicket! ${match.striker || 'Batter'} out — ${match.currentScore}/${match.currentWickets}`,
    };
    wsManager.broadcastGlobal(payload);
    await recordAudit(req, 'TEST_WICKET_NOTIFY', 'Match', matchId, `Sent test wicket alert for ${matchId}`);
    res.status(200).json(payload);
  } catch (err) {
    next(err);
  }
}

// 11. Audit Log
export async function getAdminAuditLogs(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 80));
    const logs = await AdminAuditLog.find().sort({ timestamp: -1 }).limit(limit).lean();
    res.status(200).json({ logs });
  } catch (err) {
    next(err);
  }
}

// 12. Platform Settings
export async function getAdminSettings(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const settings = await getOrCreateAppSettings();
    res.status(200).json({ settings });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminSettings(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = z
      .object({
        simulatorIntervalMs: z.number().int().min(1000).max(30000).optional(),
        aiCommentaryEnabled: z.boolean().optional(),
        chatRateLimitMax: z.number().int().min(1).max(30).optional(),
        blockedWords: z.array(z.string()).optional(),
        maintenanceBanner: z.string().max(200).optional(),
        announcementBanner: z.string().max(200).optional(),
      })
      .parse(req.body);

    const settings = await getOrCreateAppSettings();
    const before = {
      simulatorIntervalMs: settings.simulatorIntervalMs,
      aiCommentaryEnabled: settings.aiCommentaryEnabled,
      chatRateLimitMax: settings.chatRateLimitMax,
      blockedWords: settings.blockedWords,
      maintenanceBanner: settings.maintenanceBanner,
    };

    Object.assign(settings, body, { updatedAt: new Date() });
    await settings.save();

    if (typeof body.simulatorIntervalMs === 'number') {
      simulatorService.setIntervalMs(body.simulatorIntervalMs);
    }

    await recordAudit(req, 'SETTINGS_UPDATE', 'AppSettings', 'global', 'Updated platform settings', before, body);
    wsManager.broadcastGlobal({
      type: 'settings_updated',
      maintenanceBanner: settings.maintenanceBanner,
      announcementBanner: settings.announcementBanner,
      aiCommentaryEnabled: settings.aiCommentaryEnabled,
    });
    res.status(200).json({ settings });
  } catch (err) {
    next(err);
  }
}
