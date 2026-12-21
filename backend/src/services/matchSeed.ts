import { IMatch, ITeamInfo, Match } from '../models/Match';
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
