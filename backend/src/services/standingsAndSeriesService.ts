import { AdminSeries, StandingsOverride } from '../models/AdminCatalog';
import { Match } from '../models/Match';
import { MatchHistory } from '../models/MatchHistory';
import { formatOvers } from './cricketEngine';

export interface StandingEntry {
  team: string;
  shortName: string;
  color: string;
  matchCategory: string;
  played: number;
  won: number;
  lost: number;
  drawn: number;
  points: number;
  nrr: string;
  form: string[];
}

export type FormatStandingsMap = {
  T20: StandingEntry[];
  ODI: StandingEntry[];
  TEST: StandingEntry[];
};

export function buildBaseStandings(): FormatStandingsMap {
  return {
    T20: [
      { team: 'Royal Challengers Bengaluru', shortName: 'BLR', color: '#EF4444', matchCategory: 'League', played: 6, won: 5, lost: 1, drawn: 0, points: 10, nrr: '+1.420', form: ['W', 'W', 'L', 'W', 'W'] },
      { team: 'Mumbai Indians', shortName: 'MUM', color: '#3B82F6', matchCategory: 'League', played: 6, won: 4, lost: 2, drawn: 0, points: 8, nrr: '+0.845', form: ['W', 'L', 'W', 'W', 'W'] },
      { team: 'Chennai Super Kings', shortName: 'CHE', color: '#FACC15', matchCategory: 'League', played: 6, won: 4, lost: 2, drawn: 0, points: 8, nrr: '+0.510', form: ['L', 'W', 'W', 'L', 'W'] },
      { team: 'Rajasthan Royals', shortName: 'RR', color: '#EC4899', matchCategory: 'League', played: 6, won: 3, lost: 3, drawn: 0, points: 6, nrr: '+0.120', form: ['W', 'L', 'L', 'W', 'L'] },
      { team: 'India', shortName: 'IND', color: '#38BDF8', matchCategory: 'International', played: 6, won: 5, lost: 1, drawn: 0, points: 10, nrr: '+1.310', form: ['W', 'W', 'W', 'L', 'W'] },
      { team: 'Australia', shortName: 'AUS', color: '#FACC15', matchCategory: 'International', played: 6, won: 4, lost: 2, drawn: 0, points: 8, nrr: '+0.760', form: ['W', 'L', 'W', 'W', 'L'] },
      { team: 'England', shortName: 'ENG', color: '#E2E8F0', matchCategory: 'International', played: 6, won: 3, lost: 3, drawn: 0, points: 6, nrr: '+0.090', form: ['L', 'W', 'W', 'L', 'W'] },
      { team: 'South Africa', shortName: 'RSA', color: '#CBD5E1', matchCategory: 'International', played: 6, won: 2, lost: 4, drawn: 0, points: 4, nrr: '-0.410', form: ['L', 'L', 'W', 'L', 'W'] },
      { team: 'India Women', shortName: 'INDW', color: '#EC4899', matchCategory: 'Women', played: 5, won: 4, lost: 1, drawn: 0, points: 8, nrr: '+0.990', form: ['W', 'W', 'L', 'W', 'W'] },
      { team: 'Australia Women', shortName: 'AUSW', color: '#FBBF24', matchCategory: 'Women', played: 5, won: 3, lost: 2, drawn: 0, points: 6, nrr: '+0.415', form: ['L', 'W', 'W', 'L', 'W'] },
      { team: 'Karnataka', shortName: 'KAR', color: '#F97316', matchCategory: 'Domestic', played: 5, won: 4, lost: 1, drawn: 0, points: 8, nrr: '+0.880', form: ['W', 'W', 'W', 'L', 'W'] },
      { team: 'Maharashtra', shortName: 'MAH', color: '#14B8A6', matchCategory: 'Domestic', played: 5, won: 3, lost: 2, drawn: 0, points: 6, nrr: '+0.240', form: ['L', 'W', 'L', 'W', 'W'] },
    ],
    ODI: [
      { team: 'India', shortName: 'IND', color: '#38BDF8', matchCategory: 'International', played: 5, won: 4, lost: 1, drawn: 0, points: 8, nrr: '+1.180', form: ['W', 'W', 'W', 'L', 'W'] },
      { team: 'Australia', shortName: 'AUS', color: '#FACC15', matchCategory: 'International', played: 5, won: 3, lost: 2, drawn: 0, points: 6, nrr: '+0.640', form: ['L', 'W', 'W', 'W', 'L'] },
      { team: 'South Africa', shortName: 'RSA', color: '#CBD5E1', matchCategory: 'International', played: 5, won: 2, lost: 3, drawn: 0, points: 4, nrr: '-0.190', form: ['W', 'L', 'L', 'W', 'L'] },
      { team: 'England', shortName: 'ENG', color: '#E2E8F0', matchCategory: 'International', played: 5, won: 1, lost: 4, drawn: 0, points: 2, nrr: '-0.950', form: ['L', 'L', 'W', 'L', 'L'] },
      { team: 'India Women', shortName: 'INDW', color: '#EC4899', matchCategory: 'Women', played: 5, won: 4, lost: 1, drawn: 0, points: 8, nrr: '+0.910', form: ['W', 'W', 'L', 'W', 'W'] },
      { team: 'Australia Women', shortName: 'AUSW', color: '#FBBF24', matchCategory: 'Women', played: 5, won: 3, lost: 2, drawn: 0, points: 6, nrr: '+0.520', form: ['W', 'L', 'W', 'W', 'L'] },
      { team: 'Karnataka', shortName: 'KAR', color: '#F97316', matchCategory: 'Domestic', played: 5, won: 3, lost: 2, drawn: 0, points: 6, nrr: '+0.430', form: ['W', 'W', 'L', 'L', 'W'] },
      { team: 'Maharashtra', shortName: 'MAH', color: '#14B8A6', matchCategory: 'Domestic', played: 5, won: 2, lost: 3, drawn: 0, points: 4, nrr: '-0.180', form: ['L', 'W', 'L', 'W', 'L'] },
    ],
    TEST: [
      { team: 'India', shortName: 'IND', color: '#38BDF8', matchCategory: 'International', played: 8, won: 6, lost: 1, drawn: 1, points: 76, nrr: '79.17%', form: ['W', 'W', 'D', 'W', 'W'] },
      { team: 'Australia', shortName: 'AUS', color: '#FACC15', matchCategory: 'International', played: 8, won: 5, lost: 2, drawn: 1, points: 64, nrr: '66.67%', form: ['W', 'L', 'W', 'D', 'W'] },
      { team: 'England', shortName: 'ENG', color: '#E2E8F0', matchCategory: 'International', played: 8, won: 4, lost: 3, drawn: 1, points: 52, nrr: '54.17%', form: ['L', 'W', 'W', 'L', 'D'] },
      { team: 'South Africa', shortName: 'RSA', color: '#CBD5E1', matchCategory: 'International', played: 8, won: 3, lost: 4, drawn: 1, points: 40, nrr: '41.67%', form: ['W', 'L', 'D', 'L', 'W'] },
      { team: 'Karnataka', shortName: 'KAR', color: '#F97316', matchCategory: 'Domestic', played: 6, won: 3, lost: 1, drawn: 2, points: 44, nrr: '61.11%', form: ['D', 'W', 'W', 'D', 'L'] },
      { team: 'Maharashtra', shortName: 'MAH', color: '#14B8A6', matchCategory: 'Domestic', played: 6, won: 2, lost: 2, drawn: 2, points: 32, nrr: '44.44%', form: ['L', 'D', 'W', 'L', 'W'] },
      { team: 'India Women', shortName: 'INDW', color: '#EC4899', matchCategory: 'Women', played: 3, won: 2, lost: 0, drawn: 1, points: 28, nrr: '77.78%', form: ['W', 'D', 'W'] },
      { team: 'Australia Women', shortName: 'AUSW', color: '#FBBF24', matchCategory: 'Women', played: 3, won: 1, lost: 1, drawn: 1, points: 16, nrr: '38.89%', form: ['L', 'D', 'W'] },
    ],
  };
}

export async function getFormatStandingsData(): Promise<FormatStandingsMap> {
  const [completed, overrides] = await Promise.all([
    MatchHistory.find({ category: 'completed' }).maxTimeMS(5000).lean(),
    StandingsOverride.find().lean(),
  ]);
  const baseTables = buildBaseStandings();

  for (const item of completed) {
    if ((item.format || 'T20') !== 'T20' || !item.cycleNumber) continue;
    const winner = baseTables.T20.find((t) =>
      item.resultText.toLowerCase().includes(t.team.toLowerCase())
    );
    const loser = baseTables.T20.find(
      (t) =>
        t.shortName !== winner?.shortName &&
        item.title.toLowerCase().includes(t.team.toLowerCase())
    );
    if (winner) {
      winner.played += 1;
      winner.won += 1;
      winner.points += 2;
    }
    if (loser) {
      loser.played += 1;
      loser.lost += 1;
    }
  }

  for (const ov of overrides) {
    const list = baseTables[ov.format];
    const idx = list.findIndex((t) => t.shortName === ov.shortName);
    const entry: StandingEntry = {
      team: ov.team,
      shortName: ov.shortName,
      color: ov.color,
      matchCategory: ov.matchCategory,
      played: ov.played,
      won: ov.won,
      lost: ov.lost,
      drawn: ov.drawn,
      points: ov.points,
      nrr: ov.nrr,
      form: idx >= 0 ? list[idx].form : ['W'],
    };
    if (idx >= 0) list[idx] = entry;
    else list.push(entry);
  }

  baseTables.T20.sort((a, b) => b.points - a.points);
  baseTables.ODI.sort((a, b) => b.points - a.points);
  baseTables.TEST.sort((a, b) => b.points - a.points);

  return baseTables;
}

export async function getSeriesCatalogData() {
  const [liveMatches, customSeries, standings] = await Promise.all([
    Match.find(
      { isDeleted: { $ne: true } },
      {
        matchId: 1,
        title: 1,
        format: 1,
        matchCategory: 1,
        currentScore: 1,
        currentWickets: 1,
        legalBalls: 1,
        status: 1,
        venue: 1,
      }
    )
      .maxTimeMS(5000)
      .lean(),
    AdminSeries.find().lean(),
    getFormatStandingsData(),
  ]);

  const byId = new Map(liveMatches.map((m) => [m.matchId, m]));

  const baseSeries = [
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

  const bySeriesId = new Map(baseSeries.map((s) => [s.seriesId, s]));
  for (const cs of customSeries) {
    if (bySeriesId.has(cs.seriesId)) {
      const existing = bySeriesId.get(cs.seriesId)!;
      existing.name = cs.name;
      existing.status = cs.status;
      existing.seriesScore = cs.seriesScore;
      existing.totalMatches = cs.totalMatches;
    } else {
      baseSeries.push({
        seriesId: cs.seriesId,
        name: cs.name,
        matchCategory: cs.matchCategory,
        format: cs.format,
        status: cs.status,
        seriesScore: cs.seriesScore,
        totalMatches: cs.totalMatches,
        standings: standings[cs.format] || [],
        fixtures: [],
      } as (typeof baseSeries)[number]);
    }
  }

  return baseSeries;
}
