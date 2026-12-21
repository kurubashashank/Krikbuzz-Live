import { IMatch, ITeamInfo, Match } from '../models/Match';
import { MatchHistory } from '../models/MatchHistory';
import { User } from '../models/User';
import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { logger } from '../utils/logger';

export const DEMO_TEAMS: ITeamInfo[] = [
  {
    name: 'Bengaluru Blasters',
    shortName: 'BLR',
    color: '#00E676',
    players: [
      'Aarav Nair',
      'Vikramaditya Rao',
      'Rohan Kulkarni',
      'Devansh Shetty',
      'Kabir Deshmukh',
      'Pranav Iyer',
      'Siddharth Menon',
      'Tanmay Joshi',
      'Arjun Hegde',
      'Nikhil Gowda',
      'Karthik Bhat',
    ],
    bowlingOrder: [
      'Arjun Hegde',
      'Nikhil Gowda',
      'Karthik Bhat',
      'Tanmay Joshi',
      'Siddharth Menon',
    ],
  },
  {
    name: 'Mumbai Mavericks',
    shortName: 'MUM',
    color: '#38BDF8',
    players: [
      'Ishaan Sawant',
      'Reyansh Thakur',
      'Vivaan Patwardhan',
      'Aditya Gokhale',
      'Samarth Kamble',
      'Yashwant Chavan',
      'Omkar Shinde',
      'Rishi Bane',
      'Tejas Pawar',
      'Harshvardhan More',
      'Kunal Naik',
    ],
    bowlingOrder: [
      'Tejas Pawar',
      'Harshvardhan More',
      'Kunal Naik',
      'Rishi Bane',
      'Omkar Shinde',
    ],
  },
];

export function buildFreshMatchState(
  matchId = 'demo',
  lastSeq = 0,
  cycleNumber = 1
): Partial<IMatch> {
  const battingTeam = DEMO_TEAMS[0];
  const bowlingTeam = DEMO_TEAMS[1];

  return {
    matchId,
    title: 'Bengaluru Blasters vs Mumbai Mavericks',
    totalOvers: 20,
    teams: DEMO_TEAMS,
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
  const historyCount = await MatchHistory.countDocuments();
  if (historyCount === 0) {
    const now = Date.now();
    await MatchHistory.insertMany([
      {
        matchId: 'upcoming-1',
        title: 'Chennai Challengers vs Delhi Dynamos',
        category: 'upcoming',
        team1: { name: 'Chennai Challengers', shortName: 'CHE', color: '#FACC15' },
        team2: { name: 'Delhi Dynamos', shortName: 'DEL', color: '#38BDF8' },
        resultText: 'Starts Today at 19:30 IST',
        scheduledAt: new Date(now + 3 * 3600 * 1000),
      },
      {
        matchId: 'upcoming-2',
        title: 'Hyderabad Hurricanes vs Kolkata Knights',
        category: 'upcoming',
        team1: { name: 'Hyderabad Hurricanes', shortName: 'HYD', color: '#FB923C' },
        team2: { name: 'Kolkata Knights', shortName: 'KOL', color: '#A855F7' },
        resultText: 'Starts Tomorrow at 15:30 IST',
        scheduledAt: new Date(now + 24 * 3600 * 1000),
      },
      {
        matchId: 'completed-1',
        title: 'Bengaluru Blasters vs Chennai Challengers',
        category: 'completed',
        team1: { name: 'Bengaluru Blasters', shortName: 'BLR', color: '#00E676', score: '184/6 (20.0)' },
        team2: { name: 'Chennai Challengers', shortName: 'CHE', color: '#FACC15', score: '179/8 (20.0)' },
        resultText: 'Bengaluru Blasters won by 5 run(s)',
        scheduledAt: new Date(now - 24 * 3600 * 1000),
      },
      {
        matchId: 'completed-2',
        title: 'Mumbai Mavericks vs Delhi Dynamos',
        category: 'completed',
        team1: { name: 'Delhi Dynamos', shortName: 'DEL', color: '#38BDF8', score: '162/7 (20.0)' },
        team2: { name: 'Mumbai Mavericks', shortName: 'MUM', color: '#38BDF8', score: '165/4 (18.4)' },
        resultText: 'Mumbai Mavericks won by 6 wicket(s)',
        scheduledAt: new Date(now - 48 * 3600 * 1000),
      },
    ]);
  }

  const existing = await Match.findOne({ matchId: 'demo' });
  if (existing) return existing;

  const created = await Match.create(buildFreshMatchState('demo', 0, 1));
  logger.info('Seeded permanent demo match');
  return created;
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
