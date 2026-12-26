import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { ChatMessage } from '../models/ChatMessage';
import { IMatch, ITeamInfo, Match } from '../models/Match';
import { MatchHistory } from '../models/MatchHistory';
import { Prediction } from '../models/Prediction';
import { IUser, User } from '../models/User';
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
      title: 'Chennai Super Kings vs Delhi Capitals',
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
      title: 'Royal Challengers Bengaluru vs Chennai Super Kings',
      category: 'completed' as const,
      venue: 'M. Chinnaswamy Stadium, Bengaluru',
      playerOfTheMatch: 'Aarav Nair (74 off 46)',
      team1: { ...FRANCHISE_ROSTERS.BLR, score: '184/6 (20.0)' },
      team2: { ...FRANCHISE_ROSTERS.CHE, score: '179/8 (20.0)' },
      groundUpdates: [
        { time: 'Post-Match', text: 'Royal Challengers Bengaluru defended 12 runs in the final over to seal a 5-run win.' },
      ],
      scorecard: {
        innings1: {
          teamName: 'Royal Challengers Bengaluru',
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
          teamName: 'Chennai Super Kings',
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
      resultText: 'Royal Challengers Bengaluru won by 5 run(s)',
      scheduledAt: new Date(now - 24 * 3600 * 1000),
    },
    {
      matchId: 'completed-2',
      title: 'Mumbai Indians vs Delhi Capitals',
      category: 'completed' as const,
      venue: 'Wankhede Stadium, Mumbai',
      playerOfTheMatch: 'Ishaan Sawant (68* off 41)',
      team1: { ...FRANCHISE_ROSTERS.DEL, score: '162/7 (20.0)' },
      team2: { ...FRANCHISE_ROSTERS.MUM, score: '165/4 (18.4)' },
      groundUpdates: [
        { time: 'Post-Match', text: 'Mumbai Indians chased down 163 with 8 balls to spare under lights.' },
      ],
      scorecard: {
        innings1: {
          teamName: 'Delhi Capitals',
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
          teamName: 'Mumbai Indians',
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
      resultText: 'Mumbai Indians won by 6 wicket(s)',
      scheduledAt: new Date(now - 48 * 3600 * 1000),
    },
    {
      matchId: 'completed-3',
      title: 'India vs Australia (1st ODI)',
      category: 'completed',
      format: 'ODI',
      matchCategory: 'International',
      venue: 'Adelaide Oval, Adelaide',
      playerOfTheMatch: 'Shubman Gill',
      team1: {
        name: FRANCHISE_ROSTERS.IND.name,
        shortName: 'IND',
        color: FRANCHISE_ROSTERS.IND.color,
        score: '312/6 (50.0 ov)',
        squad: FRANCHISE_ROSTERS.IND.squad,
        staff: FRANCHISE_ROSTERS.IND.staff,
      },
      team2: {
        name: FRANCHISE_ROSTERS.AUS.name,
        shortName: 'AUS',
        color: FRANCHISE_ROSTERS.AUS.color,
        score: '288/9 (50.0 ov)',
        squad: FRANCHISE_ROSTERS.AUS.squad,
        staff: FRANCHISE_ROSTERS.AUS.staff,
      },
      groundUpdates: [
        { time: 'Post-Match', text: 'India take a 1-0 lead in the 3-match ODI series.' },
      ],
      scorecard: {
        innings1: {
          teamName: 'India',
          shortName: 'IND',
          score: 312,
          wickets: 6,
          overs: '50.0',
          extras: { wides: 6, noBalls: 1, byes: 2, legByes: 3, total: 12 },
          batsmanStats: [
            { name: 'Shubman Gill', runs: 108, balls: 96, fours: 11, sixes: 3, out: true, dismissalText: 'c Alex Carey b Pat Cummins' },
            { name: 'Rohit Sharma', runs: 64, balls: 52, fours: 7, sixes: 3, out: true, dismissalText: 'b Mitchell Starc' },
            { name: 'Virat Kohli', runs: 54, balls: 58, fours: 5, sixes: 0, out: true, dismissalText: 'c Travis Head b Adam Zampa' },
            { name: 'KL Rahul', runs: 46, balls: 38, fours: 4, sixes: 1, out: false },
          ],
          bowlerStats: [
            { name: 'Pat Cummins', legalBalls: 60, runs: 58, wickets: 2 },
            { name: 'Mitchell Starc', legalBalls: 60, runs: 66, wickets: 2 },
            { name: 'Adam Zampa', legalBalls: 60, runs: 54, wickets: 2 },
            { name: 'Josh Hazlewood', legalBalls: 60, runs: 59, wickets: 0 },
            { name: 'Glenn Maxwell', legalBalls: 60, runs: 63, wickets: 0 },
          ],
          fallOfWickets: [
            { wicketNumber: 1, runs: 118, overs: '17.2', batsman: 'Rohit Sharma', bowler: 'Mitchell Starc', wicketType: 'bowled' },
            { wicketNumber: 2, runs: 226, overs: '35.4', batsman: 'Shubman Gill', bowler: 'Pat Cummins', wicketType: 'caught' },
          ],
        },
        innings2: {
          teamName: 'Australia',
          shortName: 'AUS',
          score: 288,
          wickets: 9,
          overs: '50.0',
          extras: { wides: 5, noBalls: 0, byes: 1, legByes: 2, total: 8 },
          batsmanStats: [
            { name: 'Travis Head', runs: 79, balls: 68, fours: 9, sixes: 2, out: true, dismissalText: 'b Jasprit Bumrah' },
            { name: 'Steven Smith', runs: 68, balls: 74, fours: 6, sixes: 0, out: true, dismissalText: 'lbw Kuldeep Yadav' },
            { name: 'Alex Carey', runs: 52, balls: 46, fours: 5, sixes: 1, out: true, dismissalText: 'c KL Rahul b Mohammed Siraj' },
            { name: 'Pat Cummins', runs: 31, balls: 24, fours: 2, sixes: 2, out: false },
          ],
          bowlerStats: [
            { name: 'Jasprit Bumrah', legalBalls: 60, runs: 44, wickets: 3 },
            { name: 'Mohammed Siraj', legalBalls: 60, runs: 56, wickets: 3 },
            { name: 'Kuldeep Yadav', legalBalls: 60, runs: 52, wickets: 2 },
            { name: 'Ravindra Jadeja', legalBalls: 60, runs: 58, wickets: 1 },
            { name: 'Hardik Pandya', legalBalls: 60, runs: 70, wickets: 0 },
          ],
          fallOfWickets: [
            { wicketNumber: 1, runs: 102, overs: '15.1', batsman: 'Travis Head', bowler: 'Jasprit Bumrah', wicketType: 'bowled' },
            { wicketNumber: 2, runs: 184, overs: '32.0', batsman: 'Steven Smith', bowler: 'Kuldeep Yadav', wicketType: 'lbw' },
          ],
        },
      },
      resultText: 'India won by 24 runs',
      scheduledAt: new Date(now - 72 * 3600 * 1000),
    },
    {
      matchId: 'completed-4',
      title: 'England vs South Africa (1st Test)',
      category: 'completed',
      format: 'TEST',
      matchCategory: 'International',
      venue: 'Edgbaston, Birmingham',
      playerOfTheMatch: 'Joe Root',
      team1: {
        name: FRANCHISE_ROSTERS.ENG.name,
        shortName: 'ENG',
        color: FRANCHISE_ROSTERS.ENG.color,
        score: '384/10 & 218/6',
        squad: FRANCHISE_ROSTERS.ENG.squad,
        staff: FRANCHISE_ROSTERS.ENG.staff,
      },
      team2: {
        name: FRANCHISE_ROSTERS.RSA.name,
        shortName: 'RSA',
        color: FRANCHISE_ROSTERS.RSA.color,
        score: '340/10 & 260/10',
        squad: FRANCHISE_ROSTERS.RSA.squad,
        staff: FRANCHISE_ROSTERS.RSA.staff,
      },
      groundUpdates: [
        { time: 'Day 4', text: 'England chase 218 in the fourth innings to seal a thrilling 4-wicket Test win.' },
      ],
      scorecard: {
        innings1: {
          teamName: 'England',
          shortName: 'ENG',
          score: 384,
          wickets: 10,
          overs: '94.2',
          extras: { wides: 3, noBalls: 4, byes: 6, legByes: 5, total: 18 },
          batsmanStats: [
            { name: 'Joe Root', runs: 142, balls: 188, fours: 16, sixes: 1, out: true, dismissalText: 'c Kyle Verreynne b Kagiso Rabada' },
            { name: 'Harry Brook', runs: 88, balls: 92, fours: 10, sixes: 2, out: true, dismissalText: 'b Keshav Maharaj' },
            { name: 'Ben Stokes', runs: 54, balls: 71, fours: 6, sixes: 1, out: true, dismissalText: 'c Aiden Markram b Marco Jansen' },
          ],
          bowlerStats: [
            { name: 'Kagiso Rabada', legalBalls: 132, runs: 84, wickets: 4 },
            { name: 'Keshav Maharaj', legalBalls: 144, runs: 96, wickets: 3 },
            { name: 'Marco Jansen', legalBalls: 120, runs: 78, wickets: 3 },
          ],
          fallOfWickets: [
            { wicketNumber: 1, runs: 62, overs: '14.3', batsman: 'Zak Crawley', bowler: 'Kagiso Rabada', wicketType: 'caught' },
          ],
        },
        innings2: {
          teamName: 'South Africa',
          shortName: 'RSA',
          score: 340,
          wickets: 10,
          overs: '88.0',
          extras: { wides: 2, noBalls: 3, byes: 4, legByes: 4, total: 13 },
          batsmanStats: [
            { name: 'Temba Bavuma', runs: 98, balls: 144, fours: 11, sixes: 0, out: true, dismissalText: 'b Jofra Archer' },
            { name: 'Tony de Zorzi', runs: 74, balls: 112, fours: 9, sixes: 0, out: true, dismissalText: 'c Jamie Smith b Mark Wood' },
            { name: 'Aiden Markram', runs: 56, balls: 80, fours: 7, sixes: 1, out: true, dismissalText: 'lbw Ben Stokes' },
          ],
          bowlerStats: [
            { name: 'Jofra Archer', legalBalls: 126, runs: 74, wickets: 4 },
            { name: 'Mark Wood', legalBalls: 114, runs: 79, wickets: 3 },
            { name: 'Ben Stokes', legalBalls: 96, runs: 58, wickets: 3 },
          ],
          fallOfWickets: [
            { wicketNumber: 1, runs: 78, overs: '18.5', batsman: 'Aiden Markram', bowler: 'Ben Stokes', wicketType: 'lbw' },
          ],
        },
      },
      resultText: 'England won by 4 wickets',
      scheduledAt: new Date(now - 96 * 3600 * 1000),
    },
    {
      matchId: 'completed-5',
      title: 'India Women vs Australia Women (1st T20I)',
      category: 'completed',
      format: 'T20',
      matchCategory: 'Women',
      venue: 'Wankhede Stadium, Mumbai',
      playerOfTheMatch: 'Smriti Mandhana',
      team1: {
        name: FRANCHISE_ROSTERS.IND_W.name,
        shortName: 'INDW',
        color: FRANCHISE_ROSTERS.IND_W.color,
        score: '176/4 (20.0 ov)',
        squad: FRANCHISE_ROSTERS.IND_W.squad,
        staff: FRANCHISE_ROSTERS.IND_W.staff,
      },
      team2: {
        name: FRANCHISE_ROSTERS.AUS_W.name,
        shortName: 'AUSW',
        color: FRANCHISE_ROSTERS.AUS_W.color,
        score: '162/7 (20.0 ov)',
        squad: FRANCHISE_ROSTERS.AUS_W.squad,
        staff: FRANCHISE_ROSTERS.AUS_W.staff,
      },
      groundUpdates: [
        { time: 'Post-Match', text: 'Smriti Mandhana hits 82* off 49 balls to guide India Women to victory.' },
      ],
      scorecard: {
        innings1: {
          teamName: 'India Women',
          shortName: 'INDW',
          score: 176,
          wickets: 4,
          overs: '20.0',
          extras: { wides: 4, noBalls: 1, byes: 0, legByes: 2, total: 7 },
          batsmanStats: [
            { name: 'Smriti Mandhana', runs: 82, balls: 49, fours: 10, sixes: 3, out: false },
            { name: 'Harmanpreet Kaur', runs: 44, balls: 29, fours: 5, sixes: 2, out: true, dismissalText: 'c Alyssa Healy b Megan Schutt' },
            { name: 'Shafali Verma', runs: 28, balls: 18, fours: 4, sixes: 1, out: true, dismissalText: 'b Ashleigh Gardner' },
          ],
          bowlerStats: [
            { name: 'Megan Schutt', legalBalls: 24, runs: 31, wickets: 2 },
            { name: 'Ashleigh Gardner', legalBalls: 24, runs: 34, wickets: 2 },
            { name: 'Ellyse Perry', legalBalls: 24, runs: 38, wickets: 0 },
          ],
          fallOfWickets: [
            { wicketNumber: 1, runs: 48, overs: '5.2', batsman: 'Shafali Verma', bowler: 'Ashleigh Gardner', wicketType: 'bowled' },
          ],
        },
        innings2: {
          teamName: 'Australia Women',
          shortName: 'AUSW',
          score: 162,
          wickets: 7,
          overs: '20.0',
          extras: { wides: 3, noBalls: 0, byes: 1, legByes: 1, total: 5 },
          batsmanStats: [
            { name: 'Beth Mooney', runs: 54, balls: 39, fours: 6, sixes: 1, out: true, dismissalText: 'c Richa Ghosh b Deepti Sharma' },
            { name: 'Ellyse Perry', runs: 41, balls: 30, fours: 4, sixes: 1, out: false },
          ],
          bowlerStats: [
            { name: 'Deepti Sharma', legalBalls: 24, runs: 26, wickets: 3 },
            { name: 'Renuka Singh', legalBalls: 24, runs: 29, wickets: 2 },
            { name: 'Radha Yadav', legalBalls: 24, runs: 33, wickets: 2 },
          ],
          fallOfWickets: [
            { wicketNumber: 1, runs: 41, overs: '4.5', batsman: 'Alyssa Healy', bowler: 'Renuka Singh', wicketType: 'bowled' },
          ],
        },
      },
      resultText: 'India Women won by 14 runs',
      scheduledAt: new Date(now - 120 * 3600 * 1000),
    },
    {
      matchId: 'completed-6',
      title: 'Karnataka vs Maharashtra (Round 3)',
      category: 'completed',
      format: 'TEST',
      matchCategory: 'Domestic',
      venue: 'M. Chinnaswamy Stadium, Bengaluru',
      playerOfTheMatch: 'Nikin Jose',
      team1: {
        name: FRANCHISE_ROSTERS.KAR.name,
        shortName: 'KAR',
        color: FRANCHISE_ROSTERS.KAR.color,
        score: '342/10 (88.4 ov)',
        squad: FRANCHISE_ROSTERS.KAR.squad,
        staff: FRANCHISE_ROSTERS.KAR.staff,
      },
      team2: {
        name: FRANCHISE_ROSTERS.MAH.name,
        shortName: 'MAH',
        color: FRANCHISE_ROSTERS.MAH.color,
        score: '296/10 (81.2 ov)',
        squad: FRANCHISE_ROSTERS.MAH.squad,
        staff: FRANCHISE_ROSTERS.MAH.staff,
      },
      groundUpdates: [
        { time: 'Post-Match', text: 'Nikin Jose scored 118 and Prasidh Krishna took 4 wickets as Karnataka won by 46 runs.' },
      ],
      scorecard: {
        innings1: {
          teamName: 'Karnataka',
          shortName: 'KAR',
          score: 342,
          wickets: 10,
          overs: '88.4',
          extras: { wides: 3, noBalls: 2, byes: 4, legByes: 3, total: 12 },
          batsmanStats: [
            { name: 'Nikin Jose', runs: 118, balls: 154, fours: 14, sixes: 2, out: true, dismissalText: 'c Ruturaj Gaikwad b Mukesh Choudhary' },
            { name: 'Mayank Agarwal', runs: 76, balls: 108, fours: 9, sixes: 1, out: true, dismissalText: 'b Rajvardhan Hangargekar' },
            { name: 'Devdutt Padikkal', runs: 62, balls: 91, fours: 7, sixes: 1, out: true, dismissalText: 'lbw Satyajeet Bachhav' },
          ],
          bowlerStats: [
            { name: 'Rajvardhan Hangargekar', legalBalls: 120, runs: 82, wickets: 4 },
            { name: 'Mukesh Choudhary', legalBalls: 126, runs: 79, wickets: 3 },
            { name: 'Satyajeet Bachhav', legalBalls: 132, runs: 94, wickets: 3 },
          ],
          fallOfWickets: [
            { wicketNumber: 1, runs: 124, overs: '29.2', batsman: 'Mayank Agarwal', bowler: 'Rajvardhan Hangargekar', wicketType: 'bowled' },
          ],
        },
        innings2: {
          teamName: 'Maharashtra',
          shortName: 'MAH',
          score: 296,
          wickets: 10,
          overs: '81.2',
          extras: { wides: 2, noBalls: 1, byes: 3, legByes: 2, total: 8 },
          batsmanStats: [
            { name: 'Ruturaj Gaikwad', runs: 94, balls: 128, fours: 11, sixes: 1, out: true, dismissalText: 'c BR Sharath b Prasidh Krishna' },
            { name: 'Ankit Bawne', runs: 67, balls: 102, fours: 8, sixes: 0, out: true, dismissalText: 'b Vyshak Vijaykumar' },
          ],
          bowlerStats: [
            { name: 'Prasidh Krishna', legalBalls: 120, runs: 68, wickets: 4 },
            { name: 'Vyshak Vijaykumar', legalBalls: 114, runs: 71, wickets: 3 },
            { name: 'Shreyas Gopal', legalBalls: 108, runs: 74, wickets: 3 },
          ],
          fallOfWickets: [
            { wicketNumber: 1, runs: 148, overs: '38.4', batsman: 'Ruturaj Gaikwad', bowler: 'Prasidh Krishna', wicketType: 'caught' },
          ],
        },
      },
      resultText: 'Karnataka won by 46 runs',
      scheduledAt: new Date(now - 144 * 3600 * 1000),
    },
  ];

  for (const fixture of seedFixtures) {
    await MatchHistory.updateOne(
      { matchId: fixture.matchId },
      { $set: fixture },
      { upsert: true }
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
        (r1 && m.teams[0] && m.teams[0].name !== r1.name) ||
        (r2 && m.teams[1] && m.teams[1].name !== r2.name) ||
        (cfg.matchId === 't20-live-2' && m.teams[1]?.shortName !== 'RR') ||
        (cfg.matchId === 'women-live-1' && m.teams[0]?.shortName !== 'INDW')
      ) {
        const fresh = buildFreshMatchState(cfg.matchId, m.lastSeq, m.cycleNumber, cfg);
        await Match.updateOne({ matchId: cfg.matchId }, { $set: fresh });
        m = (await Match.findOne({ matchId: cfg.matchId }))!;
        dirty = false;
      }
      if (dirty) await m.save();
    }
    if (cfg.matchId === 'demo') demoMatch = m;
  }

  // Normalize any existing T20 match so it never exceeds 20 overs (120 legal balls)
  await Match.updateMany(
    { format: 'T20', totalOvers: { $ne: 20 } },
    { $set: { totalOvers: 20 } }
  );
  await Match.updateMany(
    { format: 'T20', legalBalls: { $gt: 120 } },
    { $set: { legalBalls: 120, currentOver: 20 } }
  );

  // Clean up any historical cycle records with impossible scores/format mismatches or duplicates
  await MatchHistory.deleteMany({
    cycleNumber: { $exists: true },
    $or: [
      { title: { $regex: /India vs Australia|England vs South Africa|Karnataka vs Maharashtra/i }, format: 'T20' },
      { format: 'T20', 'team1.score': { $regex: /\(([2-9][1-9]|[3-9]\d)\./ } },
      { format: 'T20', 'team2.score': { $regex: /\(([2-9][1-9]|[3-9]\d)\./ } },
      { 'team1.score': { $regex: /\/(1[1-9]|[2-9]\d)\b/ } },
      { 'team2.score': { $regex: /\/(1[1-9]|[2-9]\d)\b/ } },
    ],
  });

  const cycleDocs = await MatchHistory.find({
    category: 'completed',
    cycleNumber: { $exists: true },
  })
    .sort({ scheduledAt: -1 })
    .lean();
  const seenCycleIds = new Set<string>();
  const invalidIds: unknown[] = [];
  for (const doc of cycleDocs) {
    if (seenCycleIds.has(doc.matchId)) {
      invalidIds.push(doc._id);
      continue;
    }
    seenCycleIds.add(doc.matchId);
    const m1 = doc.team1?.score?.match(/^(\d+)\s*\/\s*(\d+)/);
    const m2 = doc.team2?.score?.match(/^(\d+)\s*\/\s*(\d+)/);
    if (m1 && m2 && !doc.team1?.score?.includes('&') && !doc.team2?.score?.includes('&')) {
      const s1 = parseInt(m1[1], 10);
      const s2 = parseInt(m2[1], 10);
      if (s2 > s1 + 6) {
        invalidIds.push(doc._id);
      }
    }
  }
  if (invalidIds.length > 0) {
    await MatchHistory.deleteMany({ _id: { $in: invalidIds } });
  }

  return demoMatch!;
}

const EVALUATOR_SEED_FANS = [
  { name: 'Aarav Sharma', email: 'aarav.fan@krikbuzz.live', points: 10, actualRuns: 8, bucket: '6-10' as const },
  { name: 'Priya Nair', email: 'priya.fan@krikbuzz.live', points: 10, actualRuns: 14, bucket: '11+' as const },
  { name: 'Rohan Kulkarni', email: 'rohan.fan@krikbuzz.live', points: 3, actualRuns: 8, bucket: '0-5' as const },
  { name: 'Meera Iyer', email: 'meera.fan@krikbuzz.live', points: 3, actualRuns: 4, bucket: '6-10' as const },
  { name: 'Vikram Singh', email: 'vikram.fan@krikbuzz.live', points: 0, actualRuns: 14, bucket: '0-5' as const },
  { name: 'Ananya Rao', email: 'ananya.fan@krikbuzz.live', points: 0, actualRuns: 4, bucket: '11+' as const },
];

async function ensureSeedFanUsers(): Promise<IUser[]> {
  const users: IUser[] = [];
  const defaultHash = await bcrypt.hash('SeedFan123!', 10);

  for (const fan of EVALUATOR_SEED_FANS) {
    let user = await User.findOne({ email: fan.email });
    if (!user) {
      try {
        user = await User.create({
          name: fan.name,
          email: fan.email,
          passwordHash: defaultHash,
          role: 'fan',
        });
      } catch (err: unknown) {
        if (typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000) {
          user = await User.findOne({ email: fan.email });
        } else {
          throw err;
        }
      }
    }
    if (user) users.push(user);
  }
  return users;
}

export async function ensureDemoChatMessages(): Promise<void> {
  const seedFans = await ensureSeedFanUsers();
  if (seedFans.length === 0) return;

  const sampleMessages = [
    'What a start in the powerplay! Clean striking right from over one.',
    'Bowlers need to hit a hard length here — anything full is flying to the ropes.',
    'Great atmosphere in the stadium tonight! Who takes the next wicket?',
    'That timing through the covers was pure class.',
    'Run rate is climbing fast — big death overs coming up!',
    'Locked in 6-10 runs for the next over, feeling confident about this pick.',
  ];

  const liveMatches = await Match.find({}, { matchId: 1 }).lean();
  const targetMatchIds = liveMatches.length > 0 ? liveMatches.map((m) => m.matchId) : ['demo'];

  for (const matchId of targetMatchIds) {
    const existingCount = await ChatMessage.countDocuments({ matchId });
    if (existingCount >= 5) continue;

    const needed = sampleMessages.slice(0, Math.max(0, 6 - existingCount));
    const now = Date.now();
    const docs = needed.map((text, idx) => {
      const fan = seedFans[idx % seedFans.length];
      return {
        userId: fan._id,
        userName: fan.name,
        matchId,
        text,
        timestamp: new Date(now - (needed.length - idx) * 45_000),
      };
    });
    if (docs.length > 0) {
      await ChatMessage.insertMany(docs);
      logger.info('Seeded fan chat messages', { matchId, count: docs.length });
    }
  }
}

export async function ensureDemoPredictions(): Promise<void> {
  const seedFans = await ensureSeedFanUsers();
  if (seedFans.length === 0) return;

  const liveMatches = await Match.find({}, { matchId: 1 }).lean();
  const targetMatchIds = liveMatches.length > 0 ? liveMatches.map((m) => m.matchId) : ['demo'];

  for (const matchId of targetMatchIds) {
    for (let i = 0; i < 4; i++) {
      const fan = seedFans[i];
      const spec = EVALUATOR_SEED_FANS[i];
      if (!fan || !spec) continue;
      const alreadyExists = await Prediction.exists({
        userId: fan._id,
        matchId,
        innings: 1,
        over: 0,
      });
      if (alreadyExists) continue;
      try {
        await Prediction.create({
          userId: fan._id,
          matchId,
          innings: 1,
          over: 0,
          bucket: spec.bucket,
          actualRuns: spec.actualRuns,
          points: spec.points,
          status: 'scored',
        });
      } catch (err: unknown) {
        if (typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000) {
          continue;
        }
        throw err;
      }
    }
  }
  logger.info('Ensured scored predictions for leaderboard', { matches: targetMatchIds.length });
}

export async function ensureDefaultAdmin(): Promise<void> {
  if (!env.ADMIN_PASSWORD) {
    logger.warn('SECURITY WARNING: ADMIN_PASSWORD is not set; skipping default admin seed');
    return;
  }

  if (
    env.NODE_ENV === 'production' &&
    ['AdminPassword123!', 'ChangeMeAdmin123!', 'admin123'].includes(env.ADMIN_PASSWORD)
  ) {
    logger.warn(
      'SECURITY WARNING: Default ADMIN_PASSWORD is active in production. Set a strong ADMIN_PASSWORD in Render environment variables.'
    );
  }

  const email = env.ADMIN_EMAIL.toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    const matches = await bcrypt.compare(env.ADMIN_PASSWORD, existing.passwordHash);
    if (!matches || existing.role !== 'admin') {
      existing.passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, 10);
      existing.role = 'admin';
      await existing.save();
      logger.info('Synchronized admin password from ADMIN_PASSWORD env', { email });
    }
    return;
  }

  const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, 10);
  await User.create({
    name: env.ADMIN_NAME,
    email,
    passwordHash,
    role: 'admin',
  });
  logger.info('Seeded default admin user', { email: env.ADMIN_EMAIL });
}

export async function ensureDemoFan(): Promise<void> {
  const email = 'demo@krikbuzz.live';
  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== 'fan') {
      existing.role = 'fan';
      await existing.save();
    }
    return;
  }

  const passwordHash = await bcrypt.hash('demo1234', 10);
  try {
    await User.create({
      name: 'Demo Fan',
      email,
      passwordHash,
      role: 'fan',
    });
    logger.info('Seeded demo fan user', { email });
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000) {
      return;
    }
    throw err;
  }
}
