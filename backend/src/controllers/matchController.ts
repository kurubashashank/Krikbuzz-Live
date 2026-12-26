import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { getOrCreateAppSettings } from '../models/AppSettings';
import { Ball } from '../models/Ball';
import { Match } from '../models/Match';
import { MatchHistory } from '../models/MatchHistory';
import { calculateRequiredRunRate, calculateRunRate, formatOvers } from '../services/cricketEngine';
import { generateInningsSummary } from '../services/aiService';
import { buildFreshMatchState } from '../services/matchSeed';
import {
  getAllPlayerProfiles,
  getFormatLeaders,
  getPlayerProfileByName,
  StatsFormat,
} from '../services/playerStatsService';
import { computeMatchAwardsAndStats } from '../services/matchAwardsService';
import { simulatorService } from '../services/simulatorService';
import { getFormatStandingsData, getSeriesCatalogData } from '../services/standingsAndSeriesService';
import { wsManager } from '../services/wsManager';
import { NotFoundError, ValidationError } from '../utils/errors';

export async function getPublicConfig(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const settings = await getOrCreateAppSettings();
    res.status(200).json({
      announcementBanner: settings.announcementBanner,
      maintenanceBanner: settings.maintenanceBanner,
      featuredMatchId: settings.featuredMatchId,
      aiCommentaryEnabled: settings.aiCommentaryEnabled,
    });
  } catch (err) {
    next(err);
  }
}

export async function listMatches(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const matches = await Match.find({ isDeleted: { $ne: true } })
      .sort({ featured: -1, createdAt: 1 })
      .lean();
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

function parseScoreText(scoreStr?: string): { runs: number; wickets: number } | null {
  if (!scoreStr || scoreStr.includes('&')) return null;
  const m = scoreStr.match(/^(\d+)\s*\/\s*(\d+)/);
  if (!m) return null;
  return { runs: parseInt(m[1], 10), wickets: parseInt(m[2], 10) };
}

function reconcileCompletedResultText<
  T extends {
    category?: string;
    team1?: { name?: string; score?: string };
    team2?: { name?: string; score?: string };
    resultText?: string;
  }
>(item: T): T {
  if (item.category !== 'completed') return item;
  const s1 = parseScoreText(item.team1?.score);
  const s2 = parseScoreText(item.team2?.score);
  if (!s1 || !s2) return item;

  const t1 = item.team1?.name || 'Team 1';
  const t2 = item.team2?.name || 'Team 2';
  let consistentResult = item.resultText || '';
  if (s1.runs > s2.runs) {
    consistentResult = `${t1} won by ${s1.runs - s2.runs} run(s)`;
  } else if (s2.runs > s1.runs) {
    consistentResult = `${t2} won by ${Math.max(1, 10 - s2.wickets)} wicket(s)`;
  } else {
    consistentResult = 'Match Tied';
  }
  return { ...item, resultText: consistentResult };
}

export async function getMatchHistory(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const [upcoming, seededCompleted, cycleCompleted] = await Promise.all([
      MatchHistory.find({ category: 'upcoming' }).sort({ scheduledAt: 1 }).limit(25).lean(),
      MatchHistory.find({ category: 'completed', cycleNumber: { $exists: false } })
        .sort({ scheduledAt: -1 })
        .lean(),
      MatchHistory.find({ category: 'completed', cycleNumber: { $exists: true } })
        .sort({ scheduledAt: -1 })
        .limit(40)
        .lean(),
    ]);
    const seenIds = new Set<string>();
    const completedRaw = [...seededCompleted, ...cycleCompleted]
      .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime())
      .filter((item) => {
        if (seenIds.has(item.matchId)) return false;
        seenIds.add(item.matchId);
        const s1 = parseScoreText(item.team1?.score);
        const s2 = parseScoreText(item.team2?.score);
        if (s1 && s2 && s2.runs > s1.runs + 6) return false;
        if (s1 && s1.wickets > 10) return false;
        if (s2 && s2.wickets > 10) return false;
        return true;
      });
    const completed = completedRaw.map((raw) => {
      const m = reconcileCompletedResultText(raw);
      return {
        ...m,
        ...computeMatchAwardsAndStats(m.scorecard, m.playerOfTheMatch),
      };
    });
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
    const normalized =
      match.category === 'completed' ? reconcileCompletedResultText(match) : match;
    const enriched =
      normalized.category === 'completed'
        ? { ...normalized, ...computeMatchAwardsAndStats(normalized.scorecard, normalized.playerOfTheMatch) }
        : normalized;
    res.status(200).json({ match: enriched });
  } catch (err) {
    next(err);
  }
}

function buildBaseStandings() {
  return {
    T20: [
      { team: 'Bengaluru Blasters', shortName: 'BLR', color: '#EF4444', matchCategory: 'League', played: 6, won: 5, lost: 1, drawn: 0, points: 10, nrr: '+1.420', form: ['W', 'W', 'L', 'W', 'W'] },
      { team: 'Mumbai Mavericks', shortName: 'MUM', color: '#3B82F6', matchCategory: 'League', played: 6, won: 4, lost: 2, drawn: 0, points: 8, nrr: '+0.845', form: ['W', 'L', 'W', 'W', 'W'] },
      { team: 'Chennai Challengers', shortName: 'CHE', color: '#FACC15', matchCategory: 'League', played: 6, won: 4, lost: 2, drawn: 0, points: 8, nrr: '+0.510', form: ['L', 'W', 'W', 'L', 'W'] },
      { team: 'Rajasthan Royals', shortName: 'RR', color: '#EC4899', matchCategory: 'League', played: 6, won: 3, lost: 3, drawn: 0, points: 6, nrr: '+0.120', form: ['W', 'L', 'L', 'W', 'L'] },
      { team: 'India Royals', shortName: 'IND', color: '#38BDF8', matchCategory: 'International', played: 6, won: 5, lost: 1, drawn: 0, points: 10, nrr: '+1.310', form: ['W', 'W', 'W', 'L', 'W'] },
      { team: 'Australia Titans', shortName: 'AUS', color: '#FACC15', matchCategory: 'International', played: 6, won: 4, lost: 2, drawn: 0, points: 8, nrr: '+0.760', form: ['W', 'L', 'W', 'W', 'L'] },
      { team: 'England Lions', shortName: 'ENG', color: '#E2E8F0', matchCategory: 'International', played: 6, won: 3, lost: 3, drawn: 0, points: 6, nrr: '+0.090', form: ['L', 'W', 'W', 'L', 'W'] },
      { team: 'South Africa Proteas', shortName: 'RSA', color: '#CBD5E1', matchCategory: 'International', played: 6, won: 2, lost: 4, drawn: 0, points: 4, nrr: '-0.410', form: ['L', 'L', 'W', 'L', 'W'] },
      { team: 'India Queens', shortName: 'INDW', color: '#EC4899', matchCategory: 'Women', played: 5, won: 4, lost: 1, drawn: 0, points: 8, nrr: '+0.990', form: ['W', 'W', 'L', 'W', 'W'] },
      { team: 'Australia Sparks', shortName: 'AUSW', color: '#FBBF24', matchCategory: 'Women', played: 5, won: 3, lost: 2, drawn: 0, points: 6, nrr: '+0.415', form: ['L', 'W', 'W', 'L', 'W'] },
      { team: 'Karnataka Tigers', shortName: 'KAR', color: '#F97316', matchCategory: 'Domestic', played: 5, won: 4, lost: 1, drawn: 0, points: 8, nrr: '+0.880', form: ['W', 'W', 'W', 'L', 'W'] },
      { team: 'Maharashtra Lions', shortName: 'MAH', color: '#14B8A6', matchCategory: 'Domestic', played: 5, won: 3, lost: 2, drawn: 0, points: 6, nrr: '+0.240', form: ['L', 'W', 'L', 'W', 'W'] },
    ],
    ODI: [
      { team: 'India Royals', shortName: 'IND', color: '#38BDF8', matchCategory: 'International', played: 5, won: 4, lost: 1, drawn: 0, points: 8, nrr: '+1.180', form: ['W', 'W', 'W', 'L', 'W'] },
      { team: 'Australia Titans', shortName: 'AUS', color: '#FACC15', matchCategory: 'International', played: 5, won: 3, lost: 2, drawn: 0, points: 6, nrr: '+0.640', form: ['L', 'W', 'W', 'W', 'L'] },
      { team: 'South Africa Proteas', shortName: 'RSA', color: '#CBD5E1', matchCategory: 'International', played: 5, won: 2, lost: 3, drawn: 0, points: 4, nrr: '-0.190', form: ['W', 'L', 'L', 'W', 'L'] },
      { team: 'England Lions', shortName: 'ENG', color: '#E2E8F0', matchCategory: 'International', played: 5, won: 1, lost: 4, drawn: 0, points: 2, nrr: '-0.950', form: ['L', 'L', 'W', 'L', 'L'] },
      { team: 'India Queens', shortName: 'INDW', color: '#EC4899', matchCategory: 'Women', played: 5, won: 4, lost: 1, drawn: 0, points: 8, nrr: '+0.910', form: ['W', 'W', 'L', 'W', 'W'] },
      { team: 'Australia Sparks', shortName: 'AUSW', color: '#FBBF24', matchCategory: 'Women', played: 5, won: 3, lost: 2, drawn: 0, points: 6, nrr: '+0.520', form: ['W', 'L', 'W', 'W', 'L'] },
      { team: 'Karnataka Tigers', shortName: 'KAR', color: '#F97316', matchCategory: 'Domestic', played: 5, won: 3, lost: 2, drawn: 0, points: 6, nrr: '+0.430', form: ['W', 'W', 'L', 'L', 'W'] },
      { team: 'Maharashtra Lions', shortName: 'MAH', color: '#14B8A6', matchCategory: 'Domestic', played: 5, won: 2, lost: 3, drawn: 0, points: 4, nrr: '-0.180', form: ['L', 'W', 'L', 'W', 'L'] },
    ],
    TEST: [
      { team: 'India Royals', shortName: 'IND', color: '#38BDF8', matchCategory: 'International', played: 8, won: 6, lost: 1, drawn: 1, points: 76, nrr: '79.17%', form: ['W', 'W', 'D', 'W', 'W'] },
      { team: 'Australia Titans', shortName: 'AUS', color: '#FACC15', matchCategory: 'International', played: 8, won: 5, lost: 2, drawn: 1, points: 64, nrr: '66.67%', form: ['W', 'L', 'W', 'D', 'W'] },
      { team: 'England Lions', shortName: 'ENG', color: '#E2E8F0', matchCategory: 'International', played: 8, won: 4, lost: 3, drawn: 1, points: 52, nrr: '54.17%', form: ['L', 'W', 'W', 'L', 'D'] },
      { team: 'South Africa Proteas', shortName: 'RSA', color: '#CBD5E1', matchCategory: 'International', played: 8, won: 4, lost: 3, drawn: 1, points: 52, nrr: '54.17%', form: ['W', 'L', 'D', 'W', 'L'] },
      { team: 'Karnataka Tigers', shortName: 'KAR', color: '#F97316', matchCategory: 'Domestic', played: 6, won: 3, lost: 1, drawn: 2, points: 44, nrr: '61.11%', form: ['D', 'W', 'W', 'D', 'L'] },
      { team: 'Maharashtra Lions', shortName: 'MAH', color: '#14B8A6', matchCategory: 'Domestic', played: 6, won: 2, lost: 2, drawn: 2, points: 32, nrr: '44.44%', form: ['L', 'D', 'W', 'L', 'W'] },
      { team: 'India Queens', shortName: 'INDW', color: '#EC4899', matchCategory: 'Women', played: 3, won: 2, lost: 0, drawn: 1, points: 28, nrr: '77.78%', form: ['W', 'D', 'W'] },
      { team: 'Australia Sparks', shortName: 'AUSW', color: '#FBBF24', matchCategory: 'Women', played: 3, won: 1, lost: 1, drawn: 1, points: 16, nrr: '44.44%', form: ['L', 'D', 'W'] },
    ],
  };
}

export async function getFormatStandings(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const standings = await getFormatStandingsData();
    res.status(200).json({ standings });
  } catch (err) {
    next(err);
  }
}

export async function getSeriesList(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const liveMatches = await Match.find({}, {
      matchId: 1,
      title: 1,
      format: 1,
      matchCategory: 1,
      currentScore: 1,
      currentWickets: 1,
      legalBalls: 1,
      status: 1,
      venue: 1,
    }).lean();

    const byId = new Map(liveMatches.map((m) => [m.matchId, m]));

    const series = [
      {
        seriesId: 'ind-aus-odi-2026',
        name: 'India vs Australia ODI Series 2026',
        matchCategory: 'International',
        format: 'ODI',
        status: 'Live',
        seriesScore: 'India Royals lead 3-match series 1-0',
        totalMatches: 3,
        fixtures: [
          { label: '1st ODI', matchId: 'completed-1', title: 'India Royals vs Australia Titans', status: 'Completed', note: 'India Royals won by 24 runs' },
          {
            label: '2nd ODI (LIVE)',
            matchId: 'odi-live-1',
            title: byId.get('odi-live-1')?.title || 'India Royals vs Australia Titans',
            status: 'Live',
            note: byId.get('odi-live-1')
              ? `${byId.get('odi-live-1')!.currentScore}/${byId.get('odi-live-1')!.currentWickets} (${formatOvers(byId.get('odi-live-1')!.legalBalls)} ov)`
              : 'Live Now',
          },
          { label: '3rd ODI', matchId: 'upcoming-1', title: 'India Royals vs Australia Titans', status: 'Upcoming', note: 'Dec 28 • Melbourne Cricket Ground' },
        ],
      },
      {
        seriesId: 'eng-rsa-test-2026',
        name: 'Basil D’Oliveira Test Series 2026',
        matchCategory: 'International',
        format: 'TEST',
        status: 'Live',
        seriesScore: 'Series tied 1-1 (4-Test Series)',
        totalMatches: 4,
        fixtures: [
          { label: '1st Test', matchId: 'completed-2', title: 'England Lions vs South Africa Proteas', status: 'Completed', note: 'England Lions won by 4 wickets' },
          {
            label: '2nd Test (LIVE)',
            matchId: 'test-live-1',
            title: byId.get('test-live-1')?.title || 'England Lions vs South Africa Proteas',
            status: 'Live',
            note: byId.get('test-live-1')
              ? `${byId.get('test-live-1')!.currentScore}/${byId.get('test-live-1')!.currentWickets} (${formatOvers(byId.get('test-live-1')!.legalBalls)} ov)`
              : 'Day 2 • Session 2',
          },
          { label: '3rd Test', matchId: 'upcoming-2', title: 'England Lions vs South Africa Proteas', status: 'Upcoming', note: 'Jan 02 • Newlands, Cape Town' },
        ],
      },
      {
        seriesId: 'krikbuzz-t20-league-2026',
        name: 'Krikbuzz Premier T20 League 2026',
        matchCategory: 'League',
        format: 'T20',
        status: 'Live',
        seriesScore: 'League Stage • Matchday 8',
        totalMatches: 14,
        fixtures: [
          {
            label: 'Match 11 (LIVE)',
            matchId: 'demo',
            title: byId.get('demo')?.title || 'Bengaluru Blasters vs Mumbai Mavericks',
            status: 'Live',
            note: byId.get('demo')
              ? `${byId.get('demo')!.currentScore}/${byId.get('demo')!.currentWickets} (${formatOvers(byId.get('demo')!.legalBalls)} ov)`
              : 'Live Now',
          },
          {
            label: 'Match 12 (LIVE)',
            matchId: 't20-live-2',
            title: byId.get('t20-live-2')?.title || 'Chennai Challengers vs Rajasthan Royals',
            status: 'Live',
            note: byId.get('t20-live-2')
              ? `${byId.get('t20-live-2')!.currentScore}/${byId.get('t20-live-2')!.currentWickets} (${formatOvers(byId.get('t20-live-2')!.legalBalls)} ov)`
              : 'Live Now',
          },
          { label: 'Match 13', matchId: 'upcoming-1', title: 'Chennai Challengers vs Delhi Dynamos', status: 'Upcoming', note: 'Starts Today at 19:30 IST' },
        ],
      },
      {
        seriesId: 'womens-t20-trophy-2026',
        name: 'Women’s Champions T20 Series 2026',
        matchCategory: 'Women',
        format: 'T20',
        status: 'Live',
        seriesScore: '5-Match Series • 2nd T20I',
        totalMatches: 5,
        fixtures: [
          {
            label: '2nd T20I (LIVE)',
            matchId: 'women-live-1',
            title: byId.get('women-live-1')?.title || 'India Queens vs Australia Sparks',
            status: 'Live',
            note: byId.get('women-live-1')
              ? `${byId.get('women-live-1')!.currentScore}/${byId.get('women-live-1')!.currentWickets} (${formatOvers(byId.get('women-live-1')!.legalBalls)} ov)`
              : 'Live Now',
          },
        ],
      },
      {
        seriesId: 'ranji-elite-2026',
        name: 'National Domestic Red-Ball Trophy 2026',
        matchCategory: 'Domestic',
        format: 'TEST',
        status: 'Live',
        seriesScore: 'Elite Group A • Round 4',
        totalMatches: 7,
        fixtures: [
          {
            label: 'Round 4 (LIVE)',
            matchId: 'domestic-live-1',
            title: byId.get('domestic-live-1')?.title || 'Karnataka Tigers vs Maharashtra Lions',
            status: 'Live',
            note: byId.get('domestic-live-1')
              ? `${byId.get('domestic-live-1')!.currentScore}/${byId.get('domestic-live-1')!.currentWickets} (${formatOvers(byId.get('domestic-live-1')!.legalBalls)} ov)`
              : 'Day 3 • Morning Session',
          },
        ],
      },
    ];

    res.status(200).json({ series });
  } catch (err) {
    next(err);
  }
}

export async function getSeriesDetail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const seriesId = String(req.params.seriesId);
    const liveMatches = await Match.find({}, {
      matchId: 1,
      title: 1,
      format: 1,
      matchCategory: 1,
      currentScore: 1,
      currentWickets: 1,
      legalBalls: 1,
      status: 1,
      venue: 1,
    }).lean();
    const byId = new Map(liveMatches.map((m) => [m.matchId, m]));
    const standings = buildBaseStandings();

    const seriesCatalog = [
      {
        seriesId: 'ind-aus-odi-2026',
        name: 'India vs Australia ODI Series 2026',
        matchCategory: 'International',
        format: 'ODI' as const,
        status: 'Live',
        seriesScore: 'India Royals lead 3-match series 1-0',
        totalMatches: 3,
        standings: standings.ODI.filter((t) => ['IND', 'AUS'].includes(t.shortName)),
        fixtures: [
          { label: '1st ODI', matchId: 'completed-1', title: 'India Royals vs Australia Titans', status: 'Completed', note: 'India Royals won by 24 runs' },
          {
            label: '2nd ODI (LIVE)',
            matchId: 'odi-live-1',
            title: byId.get('odi-live-1')?.title || 'India Royals vs Australia Titans',
            status: 'Live',
            note: byId.get('odi-live-1')
              ? `${byId.get('odi-live-1')!.currentScore}/${byId.get('odi-live-1')!.currentWickets} (${formatOvers(byId.get('odi-live-1')!.legalBalls)} ov)`
              : 'Live Now',
          },
          { label: '3rd ODI', matchId: 'upcoming-1', title: 'India Royals vs Australia Titans', status: 'Upcoming', note: 'Dec 28 • Melbourne Cricket Ground' },
        ],
      },
      {
        seriesId: 'eng-rsa-test-2026',
        name: 'Basil D’Oliveira Test Series 2026',
        matchCategory: 'International',
        format: 'TEST' as const,
        status: 'Live',
        seriesScore: 'Series tied 1-1 (4-Test Series)',
        totalMatches: 4,
        standings: standings.TEST.filter((t) => ['ENG', 'RSA'].includes(t.shortName)),
        fixtures: [
          { label: '1st Test', matchId: 'completed-2', title: 'England Lions vs South Africa Proteas', status: 'Completed', note: 'England Lions won by 4 wickets' },
          {
            label: '2nd Test (LIVE)',
            matchId: 'test-live-1',
            title: byId.get('test-live-1')?.title || 'England Lions vs South Africa Proteas',
            status: 'Live',
            note: byId.get('test-live-1')
              ? `${byId.get('test-live-1')!.currentScore}/${byId.get('test-live-1')!.currentWickets} (${formatOvers(byId.get('test-live-1')!.legalBalls)} ov)`
              : 'Day 2 • Session 2',
          },
          { label: '3rd Test', matchId: 'upcoming-2', title: 'England Lions vs South Africa Proteas', status: 'Upcoming', note: 'Jan 02 • Newlands, Cape Town' },
        ],
      },
      {
        seriesId: 'krikbuzz-t20-league-2026',
        name: 'Krikbuzz Premier T20 League 2026',
        matchCategory: 'League',
        format: 'T20' as const,
        status: 'Live',
        seriesScore: 'League Stage • Matchday 8',
        totalMatches: 14,
        standings: standings.T20.filter((t) => t.matchCategory === 'League'),
        fixtures: [
          {
            label: 'Match 11 (LIVE)',
            matchId: 'demo',
            title: byId.get('demo')?.title || 'Bengaluru Blasters vs Mumbai Mavericks',
            status: 'Live',
            note: byId.get('demo')
              ? `${byId.get('demo')!.currentScore}/${byId.get('demo')!.currentWickets} (${formatOvers(byId.get('demo')!.legalBalls)} ov)`
              : 'Live Now',
          },
          {
            label: 'Match 12 (LIVE)',
            matchId: 't20-live-2',
            title: byId.get('t20-live-2')?.title || 'Chennai Challengers vs Rajasthan Royals',
            status: 'Live',
            note: byId.get('t20-live-2')
              ? `${byId.get('t20-live-2')!.currentScore}/${byId.get('t20-live-2')!.currentWickets} (${formatOvers(byId.get('t20-live-2')!.legalBalls)} ov)`
              : 'Live Now',
          },
          { label: 'Match 13', matchId: 'upcoming-1', title: 'Chennai Challengers vs Delhi Dynamos', status: 'Upcoming', note: 'Starts Today at 19:30 IST' },
          { label: 'Match 10', matchId: 'completed-1', title: 'Bengaluru Blasters vs Chennai Challengers', status: 'Completed', note: 'Bengaluru Blasters won by 5 run(s)' },
          { label: 'Match 9', matchId: 'completed-2', title: 'Mumbai Mavericks vs Delhi Dynamos', status: 'Completed', note: 'Mumbai Mavericks won by 6 wicket(s)' },
        ],
      },
      {
        seriesId: 'womens-t20-trophy-2026',
        name: 'Women’s Champions T20 Series 2026',
        matchCategory: 'Women',
        format: 'T20' as const,
        status: 'Live',
        seriesScore: '5-Match Series • 2nd T20I',
        totalMatches: 5,
        standings: standings.T20.filter((t) => t.matchCategory === 'Women'),
        fixtures: [
          {
            label: '2nd T20I (LIVE)',
            matchId: 'women-live-1',
            title: byId.get('women-live-1')?.title || 'India Queens vs Australia Sparks',
            status: 'Live',
            note: byId.get('women-live-1')
              ? `${byId.get('women-live-1')!.currentScore}/${byId.get('women-live-1')!.currentWickets} (${formatOvers(byId.get('women-live-1')!.legalBalls)} ov)`
              : 'Live Now',
          },
          { label: '3rd T20I', matchId: 'upcoming-2', title: 'India Queens vs Australia Sparks', status: 'Upcoming', note: 'Dec 29 • DY Patil Stadium' },
        ],
      },
      {
        seriesId: 'ranji-elite-2026',
        name: 'National Domestic Red-Ball Trophy 2026',
        matchCategory: 'Domestic',
        format: 'TEST' as const,
        status: 'Live',
        seriesScore: 'Elite Group A • Round 4',
        totalMatches: 7,
        standings: standings.TEST.filter((t) => t.matchCategory === 'Domestic'),
        fixtures: [
          {
            label: 'Round 4 (LIVE)',
            matchId: 'domestic-live-1',
            title: byId.get('domestic-live-1')?.title || 'Karnataka Tigers vs Maharashtra Lions',
            status: 'Live',
            note: byId.get('domestic-live-1')
              ? `${byId.get('domestic-live-1')!.currentScore}/${byId.get('domestic-live-1')!.currentWickets} (${formatOvers(byId.get('domestic-live-1')!.legalBalls)} ov)`
              : 'Day 3 • Morning Session',
          },
        ],
      },
    ];

    const found = seriesCatalog.find((s) => s.seriesId === seriesId);
    if (!found) {
      throw new NotFoundError('Series not found');
    }

    res.status(200).json({ series: found });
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

function parseStatsFormat(raw: unknown): StatsFormat {
  const upper = typeof raw === 'string' ? raw.toUpperCase() : 'ALL';
  if (upper === 'T20' || upper === 'ODI' || upper === 'TEST') return upper;
  return 'ALL';
}

export async function listPlayers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const format = parseStatsFormat(req.query.format);
    const team = typeof req.query.team === 'string' ? req.query.team.toUpperCase() : 'ALL';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    let players = await getAllPlayerProfiles();
    if (team !== 'ALL') {
      players = players.filter((p) => p.teamShortName === team);
    }
    if (search) {
      players = players.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          p.teamName.toLowerCase().includes(search) ||
          p.role.toLowerCase().includes(search)
      );
    }

    players.sort((a, b) => b.stats[format].runs - a.stats[format].runs);
    res.status(200).json({ format, players });
  } catch (err) {
    next(err);
  }
}

export async function getPlayerLeaders(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const format = parseStatsFormat(req.query.format);
    const leaders = await getFormatLeaders(format);
    res.status(200).json(leaders);
  } catch (err) {
    next(err);
  }
}

export async function getPlayerDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const playerName = String(req.params.playerName || '');
    const player = await getPlayerProfileByName(playerName);
    if (!player) {
      throw new NotFoundError('Player not found');
    }
    res.status(200).json({ player });
  } catch (err) {
    next(err);
  }
}

export async function getInningsSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const liveMatch = await Match.findOne({ matchId }).lean();
    const histMatch = !liveMatch ? await MatchHistory.findOne({ matchId }).lean() : null;

    if (!liveMatch && !histMatch) {
      throw new NotFoundError('Match not found');
    }

    let teamName = 'Team';
    let innings = 1;
    let score = 0;
    let wickets = 0;
    let overs = '0.0';
    let batsmanStats: Array<{ name: string; runs: number; balls: number }> = [];
    let bowlerStats: Array<{ name: string; legalBalls: number; runs: number; wickets: number }> = [];
    let fallOfWickets: Array<{ wicketNumber: number; runs: number; overs: string; batsman: string; bowler: string }> = [];

    if (liveMatch) {
      const useInn1 = liveMatch.innings1Summary && (liveMatch.legalBalls < 6 || liveMatch.status === 'innings_break');
      if (useInn1 && liveMatch.innings1Summary) {
        teamName = liveMatch.innings1Summary.teamName;
        innings = 1;
        score = liveMatch.innings1Summary.score;
        wickets = liveMatch.innings1Summary.wickets;
        overs = liveMatch.innings1Summary.overs;
        batsmanStats = liveMatch.innings1Summary.batsmanStats || [];
        bowlerStats = liveMatch.innings1Summary.bowlerStats || [];
        fallOfWickets = liveMatch.innings1Summary.fallOfWickets || [];
      } else {
        teamName = liveMatch.teams[liveMatch.battingTeamIndex]?.name || liveMatch.title;
        innings = liveMatch.innings;
        score = liveMatch.currentScore;
        wickets = liveMatch.currentWickets;
        overs = formatOvers(liveMatch.legalBalls);
        batsmanStats = liveMatch.batsmanStats || [];
        bowlerStats = liveMatch.bowlerStats || [];
        fallOfWickets = liveMatch.fallOfWickets || [];
      }
    } else if (histMatch?.scorecard) {
      const inn = histMatch.scorecard.innings2 || histMatch.scorecard.innings1;
      if (inn) {
        teamName = inn.teamName;
        innings = histMatch.scorecard.innings2 ? 2 : 1;
        score = inn.score;
        wickets = inn.wickets;
        overs = inn.overs;
        batsmanStats = inn.batsmanStats || [];
        bowlerStats = inn.bowlerStats || [];
        fallOfWickets = inn.fallOfWickets || [];
      }
    }

    const sortedBat = [...batsmanStats].sort((a, b) => b.runs - a.runs || a.balls - b.balls);
    const topScorer = sortedBat[0]
      ? { name: sortedBat[0].name, runs: sortedBat[0].runs, balls: sortedBat[0].balls }
      : null;

    const sortedBowl = [...bowlerStats].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);
    const bestBowler = sortedBowl[0]
      ? {
          name: sortedBowl[0].name,
          wickets: sortedBowl[0].wickets,
          runs: sortedBowl[0].runs,
          overs: formatOvers(sortedBowl[0].legalBalls),
        }
      : null;

    let turningPoint = `Steady innings progression to ${score}/${wickets} (${overs} ov)`;
    if (fallOfWickets.length > 0) {
      const keyWicket = fallOfWickets[fallOfWickets.length - 1];
      turningPoint = `Wicket #${keyWicket.wicketNumber}: ${keyWicket.batsman} fell at ${keyWicket.runs}/${keyWicket.wicketNumber} (${keyWicket.overs} ov) to ${keyWicket.bowler}`;
    } else if (topScorer && topScorer.runs >= 30) {
      turningPoint = `${topScorer.name}'s ${topScorer.runs} off ${topScorer.balls} balls set the tempo`;
    }

    const isInningsComplete = Boolean(
      histMatch ||
        (liveMatch?.innings1Summary && (liveMatch.legalBalls < 6 || liveMatch.status === 'innings_break')) ||
        liveMatch?.status === 'innings_break' ||
        liveMatch?.status === 'completed'
    );

    const generated = await generateInningsSummary({
      teamName,
      score,
      wickets,
      overs,
      isInningsComplete,
      topScorer,
      bestBowler,
      turningPoint,
    });

    res.status(200).json({
      inningsSummary: {
        matchId,
        title: liveMatch?.title || histMatch?.title || matchId,
        innings,
        teamName,
        score,
        wickets,
        overs,
        isInningsComplete,
        ...generated,
      },
    });
  } catch (err) {
    next(err);
  }
}
