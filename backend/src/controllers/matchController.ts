import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { Ball } from '../models/Ball';
import { Match } from '../models/Match';
import { MatchHistory } from '../models/MatchHistory';
import { calculateRequiredRunRate, calculateRunRate, formatOvers } from '../services/cricketEngine';
import { buildFreshMatchState } from '../services/matchSeed';
import { simulatorService } from '../services/simulatorService';
import { wsManager } from '../services/wsManager';
import { NotFoundError, ValidationError } from '../utils/errors';

export async function listMatches(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const matches = await Match.find().sort({ createdAt: 1 }).lean();
    const enriched = matches.map((m) => ({
      ...m,
      overs: formatOvers(m.legalBalls),
      runRate: calculateRunRate(m.currentScore, m.legalBalls),
      requiredRunRate: calculateRequiredRunRate(m.target, m.currentScore, m.legalBalls, m.totalOvers),
    }));
    res.status(200).json({ matches: enriched });
  } catch (err) {
    next(err);
  }
}

export async function getMatchHistory(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const [upcoming, completed] = await Promise.all([
      MatchHistory.find({ category: 'upcoming' }).sort({ scheduledAt: 1 }).limit(10).lean(),
      MatchHistory.find({ category: 'completed' }).sort({ scheduledAt: -1 }).limit(15).lean(),
    ]);
    res.status(200).json({ upcoming, completed });
  } catch (err) {
    next(err);
  }
}

export async function getMatchHistoryDetail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.matchId);
    const match = await MatchHistory.findOne({ matchId }).lean();
    if (!match) {
      throw new NotFoundError('Match details not found');
    }
    res.status(200).json({ match });
  } catch (err) {
    next(err);
  }
}

export async function getMatchBalls(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const matchExists = await Match.exists({ matchId });
    if (!matchExists) {
      throw new NotFoundError('Match not found');
    }

    const sinceRaw = req.query.since as string | undefined;
    const since = sinceRaw !== undefined ? parseInt(sinceRaw, 10) : 0;
    if (Number.isNaN(since) || since < 0) {
      throw new ValidationError('Query parameter "since" must be a non-negative integer');
    }

    const limitRaw = req.query.limit as string | undefined;
    const limit = limitRaw ? Math.min(500, Math.max(1, parseInt(limitRaw, 10) || 200)) : 500;

    const balls = await Ball.find({ matchId, seq: { $gt: since } })
      .sort({ seq: 1 })
      .limit(limit)
      .lean();

    res.status(200).json({ balls });
  } catch (err) {
    next(err);
  }
}

export const simulateSchema = z
  .object({
    action: z.enum(['tick', 'pause', 'resume', 'reset']).optional().default('tick'),
  })
  .optional();

export async function simulateMatch(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const match = await Match.findOne({ matchId });
    if (!match) {
      throw new NotFoundError('Match not found');
    }

    const action = (req.body as { action?: string } | undefined)?.action || 'tick';

    if (action === 'pause') {
      match.simulatorPaused = true;
      await match.save();
      res.status(200).json({ status: 'paused', simulatorRunning: simulatorService.isRunning() });
      return;
    }

    if (action === 'resume') {
      match.simulatorPaused = false;
      await match.save();
      simulatorService.start();
      res.status(200).json({ status: 'resumed', simulatorRunning: simulatorService.isRunning() });
      return;
    }

    if (action === 'reset') {
      const fresh = buildFreshMatchState(matchId, match.lastSeq, match.cycleNumber + 1);
      await Match.updateOne({ matchId }, { $set: fresh });
      await Ball.deleteMany({ matchId });
      wsManager.broadcastEvent(matchId, { type: 'match_reset', cycleNumber: match.cycleNumber + 1 });
      res.status(200).json({ status: 'reset', cycleNumber: match.cycleNumber + 1 });
      return;
    }

    // Default: 'tick' -> generate a delivery immediately
    const ball = await simulatorService.tick(matchId);
    res.status(200).json({
      status: 'ticked',
      ball: ball ? ball.toObject() : null,
    });
  } catch (err) {
    next(err);
  }
}
