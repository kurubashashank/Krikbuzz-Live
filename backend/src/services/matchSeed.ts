import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { IMatch, ITeamInfo, Match } from '../models/Match';
import { MatchHistory } from '../models/MatchHistory';
import { User } from '../models/User';
import { logger } from '../utils/logger';
import { FRANCHISE_ROSTERS } from './teamRosters';

export const DEMO_TEAMS: ITeamInfo[] = [
  {
    name: FRANCHISE_ROSTERS.BLR.name,
    shortName: FRANCHISE_ROSTERS.BLR.shortName,
    color: FRANCHISE_ROSTERS.BLR.color,
    players: FRANCHISE_ROSTERS.BLR.squad.slice(0, 11).map((p) => p.name),
    bowlingOrder: ['Arjun Hegde', 'Nikhil Gowda', 'Karthik Bhat', 'Tanmay Joshi', 'Siddharth Menon'],
  },
  {
    name: FRANCHISE_ROSTERS.MUM.name,
    shortName: FRANCHISE_ROSTERS.MUM.shortName,
    color: FRANCHISE_ROSTERS.MUM.color,
    players: FRANCHISE_ROSTERS.MUM.squad.slice(0, 11).map((p) => p.name),
    bowlingOrder: ['Tejas Pawar', 'Harshvardhan More', 'Kunal Naik', 'Rishi Bane', 'Omkar Shinde'],
  },
];

export function buildFreshMatchState(
  matchId = 'demo',
  lastSeq = 0,
  cycleNumber = 1,
  options?: {
    format?: 'T20' | 'ODI' | 'TEST';
    matchCategory?: 'International' | 'League' | 'Domestic' | 'Women';
    totalOvers?: number;
    maxInnings?: number;
    venue?: string;
    day?: number;
    session?: string;
    team1Key?: string;
    team2Key?: string;
  }
): Partial<IMatch> {
  const format = options?.format || 'T20';
  const matchCategory = options?.matchCategory || 'League';
  const totalOvers = options?.totalOvers ?? (format === 'ODI' ? 50 : format === 'TEST' ? 90 : 20);
  const maxInnings = options?.maxInnings ?? (format === 'TEST' ? 4 : 2);

  const r1 = FRANCHISE_ROSTERS[options?.team1Key || 'BLR'] || FRANCHISE_ROSTERS.BLR;
  const r2 = FRANCHISE_ROSTERS[options?.team2Key || 'MUM'] || FRANCHISE_ROSTERS.MUM;

  const teams: ITeamInfo[] = [
    {
      name: r1.name,
      shortName: r1.shortName,
      color: r1.color,
      players: r1.squad.slice(0, 11).map((p) => p.name),
      bowlingOrder: r1.squad.slice(6, 11).map((p) => p.name),
    },
    {
      name: r2.name,
      shortName: r2.shortName,
      color: r2.color,
      players: r2.squad.slice(0, 11).map((p) => p.name),
      bowlingOrder: r2.squad.slice(6, 11).map((p) => p.name),
    },
  ];

  const battingTeam = teams[0];
  const bowlingTeam = teams[1];

  return {
    matchId,
    title: `${r1.name} vs ${r2.name}`,
    format,
    matchCategory,
    totalOvers,
    maxInnings,
    venue: options?.venue || 'M. Chinnaswamy Stadium, Bengaluru',
    day: options?.day,
    session: options?.session,
    teams,
    innings: 1,
    battingTeamIndex: 0,
    bowlingTeamIndex: 1,
    status: 'live',
    currentScore: 0,
    currentWickets: 0,
    legalBalls: 0,
    currentOver: 0,
    target: null,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 },
    innings1Summary: null,
    striker: battingTeam.players[0],
    nonStriker: battingTeam.players[1],
    bowler: bowlingTeam.bowlingOrder[0],
    nextBatsmanIndex: 2,
    nextBowlerIndex: 1,
    partnership: {
      runs: 0,
      balls: 0,
      batsman1: battingTeam.players[0],
      batsman2: battingTeam.players[1],
    },
    batsmanStats: [
      { name: battingTeam.players[0], runs: 0, balls: 0, fours: 0, sixes: 0, out: false },
      { name: battingTeam.players[1], runs: 0, balls: 0, fours: 0, sixes: 0, out: false },
    ],
    bowlerStats: [{ name: bowlingTeam.bowlingOrder[0], legalBalls: 0, runs: 0, wickets: 0 }],
    fallOfWickets: [],
    recentBalls: [],
    lastSeq,
    cycleNumber,
    simulatorPaused: false,
    resultText: null,
  };
}

export async function ensureDemoMatch(): Promise<IMatch> {
  const now = Date.now();
  const seedFixtures = [
    {
      matchId: 'upcoming-1',
      title: 'Chennai Challengers vs Delhi Dynamos',
      category: 'upcoming' as const,
      venue: 'MA Chidambaram Stadium, Chennai',
      team1: FRANCHISE_ROSTERS.CHE,
      team2: FRANCHISE_ROSTERS.DEL,
      groundUpdates: [
        { time: '17:45 IST', text: 'Both squads have arrived at the ground and begun fielding drills.' },
        { time: '18:10 IST', text: 'Pitch report: Dry surface expected to assist spinners in the middle overs.' },
        { time: '18:30 IST', text: 'Clear skies, 28°C, light coastal breeze. Toss scheduled at 19:00 IST.' },
      ],
      resultText: 'Starts Today at 19:30 IST',
      scheduledAt: new Date(now + 3 * 3600 * 1000),
    },
    {
      matchId: 'upcoming-2',
      title: 'Hyderabad Hurricanes vs Kolkata Knights',
      category: 'upcoming' as const,
      venue: 'Rajiv Gandhi International Stadium, Hyderabad',
      team1: FRANCHISE_ROSTERS.HYD,
      team2: FRANCHISE_ROSTERS.KOL,
      groundUpdates: [
        { time: '10:30 IST', text: 'Ground staff rolling the main square; high-scoring batting track anticipated.' },
        { time: '12:00 IST', text: 'Hyderabad Hurricanes completed optional net session; full squad fit and available.' },
      ],
      resultText: 'Starts Tomorrow at 15:30 IST',
      scheduledAt: new Date(now + 24 * 3600 * 1000),
    },
    {
      matchId: 'completed-1',
      title: 'Bengaluru Blasters vs Chennai Challengers',
      category: 'completed' as const,
      venue: 'M. Chinnaswamy Stadium, Bengaluru',
      playerOfTheMatch: 'Aarav Nair (74 off 46)',
      team1: { ...FRANCHISE_ROSTERS.BLR, score: '184/6 (20.0)' },
      team2: { ...FRANCHISE_ROSTERS.CHE, score: '179/8 (20.0)' },
      groundUpdates: [
        { time: 'Post-Match', text: 'Bengaluru Blasters defended 12 runs in the final over to seal a 5-run win.' },
      ],
      scorecard: {
        innings1: {
          teamName: 'Bengaluru Blasters',
          shortName: 'BLR',
          score: 184,
          wickets: 6,
          overs: '20.0',
          extras: { wides: 5, noBalls: 1, byes: 1, legByes: 2, total: 9 },
          batsmanStats: [
            { name: 'Aarav Nair', runs: 74, balls: 46, fours: 8, sixes: 3, out: true, dismissalText: 'c Karthikeyan b Bala Murugan' },
            { name: 'Vikramaditya Rao', runs: 28, balls: 21, fours: 4, sixes: 0, out: true, dismissalText: 'b Murali Raghavan' },
            { name: 'Rohan Kulkarni', runs: 36, balls: 24, fours: 3, sixes: 2, out: true, dismissalText: 'lbw b Ashwin Sundaram' },
            { name: 'Devansh Shetty', runs: 19, balls: 14, fours: 2, sixes: 0, out: true, dismissalText: 'c Arvind b Senthil Kumar' },
            { name: 'Kabir Deshmukh', runs: 12, balls: 9, fours: 1, sixes: 0, out: false },
            { name: 'Pranav Iyer', runs: 6, balls: 6, fours: 0, sixes: 0, out: true, dismissalText: 'run out' },
          ],
          bowlerStats: [
            { name: 'Bala Murugan', legalBalls: 24, runs: 34, wickets: 2 },
            { name: 'Murali Raghavan', legalBalls: 24, runs: 31, wickets: 1 },
            { name: 'Ashwin Sundaram', legalBalls: 24, runs: 38, wickets: 1 },
            { name: 'Senthil Kumar', legalBalls: 24, runs: 41, wickets: 1 },
            { name: 'Vigneshwaran S', legalBalls: 24, runs: 37, wickets: 0 },
          ],
          fallOfWickets: [
            { wicketNumber: 1, runs: 54, overs: '6.2', batsman: 'Vikramaditya Rao', bowler: 'Murali Raghavan', wicketType: 'bowled' },
            { wicketNumber: 2, runs: 121, overs: '13.4', batsman: 'Rohan Kulkarni', bowler: 'Ashwin Sundaram', wicketType: 'lbw' },
            { wicketNumber: 3, runs: 152, overs: '16.5', batsman: 'Aarav Nair', bowler: 'Bala Murugan', wicketType: 'caught' },
          ],
        },
        innings2: {
          teamName: 'Chennai Challengers',
          shortName: 'CHE',
          score: 179,
          wickets: 8,
          overs: '20.0',
          extras: { wides: 4, noBalls: 0, byes: 0, legByes: 3, total: 7 },
          batsmanStats: [
            { name: 'Arvind Natarajan', runs: 41, balls: 29, fours: 5, sixes: 1, out: true, dismissalText: 'b Arjun Hegde' },
            { name: 'Karthikeyan Subramanian', runs: 52, balls: 34, fours: 4, sixes: 3, out: true, dismissalText: 'c Aarav Nair b Nikhil Gowda' },
            { name: 'Prashanth Venkat', runs: 27, balls: 20, fours: 3, sixes: 0, out: true, dismissalText: 'c Kabir b Karthik Bhat' },
            { name: 'Surya Prakash', runs: 33, balls: 18, fours: 2, sixes: 3, out: true, dismissalText: 'b Arjun Hegde' },
            { name: 'Vigneshwaran S', runs: 19, balls: 19, fours: 1, sixes: 0, out: false },
          ],
          bowlerStats: [
            { name: 'Arjun Hegde', legalBalls: 24, runs: 32, wickets: 3 },
            { name: 'Nikhil Gowda', legalBalls: 24, runs: 39, wickets: 2 },
            { name: 'Karthik Bhat', legalBalls: 24, runs: 29, wickets: 2 },
            { name: 'Tanmay Joshi', legalBalls: 24, runs: 42, wickets: 1 },
            { name: 'Siddharth Menon', legalBalls: 24, runs: 34, wickets: 0 },
          ],
          fallOfWickets: [
            { wicketNumber: 1, runs: 72, overs: '8.1', batsman: 'Arvind Natarajan', bowler: 'Arjun Hegde', wicketType: 'bowled' },
            { wicketNumber: 2, runs: 118, overs: '13.5', batsman: 'Karthikeyan Subramanian', bowler: 'Nikhil Gowda', wicketType: 'caught' },
          ],
        },
      },
      resultText: 'Bengaluru Blasters won by 5 run(s)',
      scheduledAt: new Date(now - 24 * 3600 * 1000),
    },
    {
      matchId: 'completed-2',
      title: 'Mumbai Mavericks vs Delhi Dynamos',
      category: 'completed' as const,
      venue: 'Wankhede Stadium, Mumbai',
      playerOfTheMatch: 'Ishaan Sawant (68* off 41)',
      team1: { ...FRANCHISE_ROSTERS.DEL, score: '162/7 (20.0)' },
      team2: { ...FRANCHISE_ROSTERS.MUM, score: '165/4 (18.4)' },
      groundUpdates: [
        { time: 'Post-Match', text: 'Mumbai Mavericks chased down 163 with 8 balls to spare under lights.' },
      ],
      scorecard: {
        innings1: {
          teamName: 'Delhi Dynamos',
          shortName: 'DEL',
          score: 162,
          wickets: 7,
          overs: '20.0',
          extras: { wides: 3, noBalls: 1, byes: 0, legByes: 2, total: 6 },
          batsmanStats: [
            { name: 'Raghav Malhotra', runs: 49, balls: 35, fours: 6, sixes: 1, out: true, dismissalText: 'c Reyansh b Tejas Pawar' },
            { name: 'Kabir Ahluwalia', runs: 31, balls: 24, fours: 3, sixes: 1, out: true, dismissalText: 'b Rishi Bane' },
            { name: 'Yuvraj Khanna', runs: 44, balls: 31, fours: 4, sixes: 2, out: true, dismissalText: 'c Samarth b Harshvardhan More' },
            { name: 'Naman Bhardwaj', runs: 22, balls: 18, fours: 1, sixes: 1, out: false },
          ],
          bowlerStats: [
            { name: 'Tejas Pawar', legalBalls: 24, runs: 28, wickets: 2 },
            { name: 'Harshvardhan More', legalBalls: 24, runs: 35, wickets: 2 },
            { name: 'Rishi Bane', legalBalls: 24, runs: 27, wickets: 2 },
            { name: 'Kunal Naik', legalBalls: 24, runs: 33, wickets: 1 },
            { name: 'Omkar Shinde', legalBalls: 24, runs: 37, wickets: 0 },
          ],
          fallOfWickets: [
            { wicketNumber: 1, runs: 64, overs: '7.4', batsman: 'Kabir Ahluwalia', bowler: 'Rishi Bane', wicketType: 'bowled' },
          ],
        },
        innings2: {
          teamName: 'Mumbai Mavericks',
          shortName: 'MUM',
          score: 165,
          wickets: 4,
          overs: '18.4',
          extras: { wides: 4, noBalls: 0, byes: 1, legByes: 1, total: 6 },
          batsmanStats: [
            { name: 'Ishaan Sawant', runs: 68, balls: 41, fours: 7, sixes: 3, out: false },
            { name: 'Reyansh Thakur', runs: 34, balls: 25, fours: 4, sixes: 1, out: true, dismissalText: 'c Kabir b Siddhant Gill' },
            { name: 'Vivaan Patwardhan', runs: 29, balls: 22, fours: 3, sixes: 0, out: true, dismissalText: 'b Mayank Tyagi' },
            { name: 'Samarth Kamble', runs: 21, balls: 16, fours: 1, sixes: 1, out: false },
          ],
          bowlerStats: [
            { name: 'Siddhant Gill', legalBalls: 24, runs: 36, wickets: 2 },
            { name: 'Mayank Tyagi', legalBalls: 24, runs: 30, wickets: 1 },
            { name: 'Rohan Yadav', legalBalls: 24, runs: 38, wickets: 1 },
            { name: 'Keshav Sharma', legalBalls: 22, runs: 32, wickets: 0 },
            { name: 'Anirudh Chauhan', legalBalls: 18, runs: 27, wickets: 0 },
          ],
          fallOfWickets: [
            { wicketNumber: 1, runs: 58, overs: '6.3', batsman: 'Reyansh Thakur', bowler: 'Siddhant Gill', wicketType: 'caught' },
          ],
        },
      },
      resultText: 'Mumbai Mavericks won by 6 wicket(s)',
      scheduledAt: new Date(now - 48 * 3600 * 1000),
    },
  ];

  for (const fixture of seedFixtures) {
    await MatchHistory.updateOne(
      { matchId: fixture.matchId },
      { $setOnInsert: fixture },
      { upsert: true }
    );
    // Upgrade legacy seeded docs that lacked squad/staff
    await MatchHistory.updateOne(
      { matchId: fixture.matchId, 'team1.squad': { $size: 0 } },
      { $set: fixture }
    );
    await MatchHistory.updateOne(
      { matchId: fixture.matchId, 'team1.squad': { $exists: false } },
      { $set: fixture }
    );
  }

  const liveMatchConfigs = [
    {
      matchId: 'demo',
      format: 'T20' as const,
      matchCategory: 'League' as const,
      totalOvers: 20,
      maxInnings: 2,
      venue: 'M. Chinnaswamy Stadium, Bengaluru',
      team1Key: 'BLR',
      team2Key: 'MUM',
    },
    {
      matchId: 't20-live-2',
      format: 'T20' as const,
      matchCategory: 'League' as const,
      totalOvers: 20,
      maxInnings: 2,
      venue: 'MA Chidambaram Stadium, Chennai',
      team1Key: 'CHE',
      team2Key: 'RR',
    },
    {
      matchId: 'odi-live-1',
      format: 'ODI' as const,
      matchCategory: 'International' as const,
      totalOvers: 50,
      maxInnings: 2,
      venue: 'Wankhede Stadium, Mumbai',
      team1Key: 'IND',
      team2Key: 'AUS',
    },
    {
      matchId: 'test-live-1',
      format: 'TEST' as const,
      matchCategory: 'International' as const,
      totalOvers: 90,
      maxInnings: 4,
      venue: "Lord's Cricket Ground, London",
      day: 2,
      session: 'Session 2',
      team1Key: 'ENG',
      team2Key: 'RSA',
    },
    {
      matchId: 'women-live-1',
      format: 'T20' as const,
      matchCategory: 'Women' as const,
      totalOvers: 20,
      maxInnings: 2,
      venue: 'DY Patil Stadium, Navi Mumbai',
      team1Key: 'IND_W',
      team2Key: 'AUS_W',
    },
    {
      matchId: 'domestic-live-1',
      format: 'TEST' as const,
      matchCategory: 'Domestic' as const,
      totalOvers: 90,
      maxInnings: 4,
      venue: 'KSCA Stadium, Hubballi',
      day: 3,
      session: 'Morning Session',
      team1Key: 'KAR',
      team2Key: 'MAH',
    },
  ];

  let demoMatch: IMatch | null = null;
  for (const cfg of liveMatchConfigs) {
    let m = await Match.findOne({ matchId: cfg.matchId });
    if (!m) {
      m = await Match.create(buildFreshMatchState(cfg.matchId, 0, 1, cfg));
      logger.info('Seeded live match', { matchId: cfg.matchId, format: cfg.format });
    } else {
      let dirty = false;
      if (m.matchCategory !== cfg.matchCategory) {
        m.matchCategory = cfg.matchCategory;
        dirty = true;
      }
      const r1 = FRANCHISE_ROSTERS[cfg.team1Key];
      const r2 = FRANCHISE_ROSTERS[cfg.team2Key];
      if (r1 && m.teams[0] && m.teams[0].color !== r1.color) {
        m.teams[0].color = r1.color;
        dirty = true;
      }
      if (r2 && m.teams[1] && m.teams[1].color !== r2.color) {
        m.teams[1].color = r2.color;
        dirty = true;
      }
      if (
        (cfg.matchId === 't20-live-2' && m.teams[1]?.shortName !== 'RR') ||
        (cfg.matchId === 'women-live-1' && m.teams[0]?.shortName !== 'INDW')
      ) {
        const fresh = buildFreshMatchState(cfg.matchId, m.lastSeq, m.cycleNumber, cfg);
        await Match.updateOne({ matchId: cfg.matchId }, { $set: fresh });
        dirty = false;
      }
      if (dirty) await m.save();
    }
    if (cfg.matchId === 'demo') demoMatch = m;
  }

  return demoMatch!;
}

export async function ensureDefaultAdmin(): Promise<void> {
  if (!env.ADMIN_PASSWORD) {
    logger.warn('ADMIN_PASSWORD not set; skipping default admin seed');
    return;
  }

  const existing = await User.findOne({ email: env.ADMIN_EMAIL.toLowerCase() });
  if (existing) return;

  const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, 10);
  await User.create({
    name: env.ADMIN_NAME,
    email: env.ADMIN_EMAIL.toLowerCase(),
    passwordHash,
    role: 'admin',
  });
  logger.info('Seeded default admin user', { email: env.ADMIN_EMAIL });
}
