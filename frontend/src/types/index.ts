export type UserRole = 'fan' | 'admin';

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface TeamInfo {
  name: string;
  shortName: string;
  color: string;
  players: string[];
  bowlingOrder: string[];
}

export interface BatsmanStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  dismissalText?: string;
}

export interface BowlerStat {
  name: string;
  legalBalls: number;
  runs: number;
  wickets: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  runs: number;
  overs: string;
  batsman: string;
  bowler: string;
  wicketType: string;
}

export interface RecentBall {
  seq: number;
  over: number;
  ball: number;
  runs: number;
  wicket: boolean;
  extraType: string | null;
  label: string;
}

export type MatchFormat = 'T20' | 'ODI' | 'TEST';
export type MatchCategory = 'International' | 'League' | 'Domestic' | 'Women';

export interface MatchData {
  matchId: string;
  title: string;
  format?: MatchFormat;
  matchCategory?: MatchCategory;
  totalOvers: number;
  maxInnings?: number;
  venue?: string;
  day?: number;
  session?: string;
  teams: TeamInfo[];
  innings: number;
  battingTeamIndex: 0 | 1;
  bowlingTeamIndex: 0 | 1;
  status: 'live' | 'innings_break' | 'completed';
  currentScore: number;
  currentWickets: number;
  legalBalls: number;
  currentOver: number;
  overs?: string;
  runRate?: number;
  requiredRunRate?: number | null;
  target: number | null;
  extras: {
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
    total: number;
  };
  innings1Summary: {
    teamName: string;
    shortName: string;
    score: number;
    wickets: number;
    overs: string;
    legalBalls: number;
    extras?: {
      wides: number;
      noBalls: number;
      byes: number;
      legByes: number;
      total: number;
    };
    batsmanStats?: BatsmanStat[];
    bowlerStats?: BowlerStat[];
    fallOfWickets?: FallOfWicket[];
  } | null;
  striker: string;
  nonStriker: string;
  bowler: string;
  partnership: {
    runs: number;
    balls: number;
    batsman1: string;
    batsman2: string;
  };
  batsmanStats: BatsmanStat[];
  bowlerStats: BowlerStat[];
  fallOfWickets: FallOfWicket[];
  recentBalls: RecentBall[];
  lastSeq: number;
  cycleNumber: number;
  simulatorPaused: boolean;
  resultText: string | null;
}

export interface BallData {
  innings: number;
  over: number;
  ball: number;
  seq: number;
  isLegal: boolean;
  runs: number;
  batRuns: number;
  extras: number;
  extraType: string | null;
  wicket: boolean;
  wicketType: string | null;
  batsman: string;
  bowler: string;
  commentary: string;
  timestamp: string;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface PredictionData {
  _id: string;
  userId: string;
  matchId: string;
  innings: 1 | 2;
  over: number;
  bucket: PredictionBucket;
  actualRuns: number | null;
  points: number;
  status: 'pending' | 'scored';
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
}

export interface ChatMessageData {
  _id: string;
  userId: string;
  userName: string;
  matchId: string;
  text: string;
  timestamp: string;
}

export type WsStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface SquadMember {
  name: string;
  role: string;
}

export interface TeamStaff {
  headCoach: string;
  mentor: string;
  battingCoach: string;
  bowlingCoach: string;
  physiotherapist: string;
  teamManager: string;
}

export interface InningsScorecard {
  teamName: string;
  shortName: string;
  score: number;
  wickets: number;
  overs: string;
  extras: {
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
    total: number;
  };
  batsmanStats: BatsmanStat[];
  bowlerStats: BowlerStat[];
  fallOfWickets: FallOfWicket[];
}

export interface GroundUpdate {
  time: string;
  text: string;
}

export interface MatchHistoryItem {
  _id: string;
  matchId: string;
  title: string;
  category: 'upcoming' | 'completed';
  format?: MatchFormat;
  matchCategory?: MatchCategory;
  venue: string;
  playerOfTheMatch?: string;
  team1: {
    name: string;
    shortName: string;
    color: string;
    score?: string;
    squad?: SquadMember[];
    staff?: TeamStaff;
  };
  team2: {
    name: string;
    shortName: string;
    color: string;
    score?: string;
    squad?: SquadMember[];
    staff?: TeamStaff;
  };
  groundUpdates?: GroundUpdate[];
  scorecard?: {
    innings1: InningsScorecard;
    innings2: InningsScorecard;
  };
  resultText: string;
  scheduledAt: string;
  cycleNumber?: number;
}
