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
  city?: string;
  seriesName?: string;
  statusBanner?: string | null;
  featured?: boolean;
  isDeleted?: boolean;
  playerOfTheMatch?: string;
  day?: number;
  session?: string;
  teams: TeamInfo[];
  innings: number;
  battingTeamIndex: 0 | 1;
  bowlingTeamIndex: 0 | 1;
  status: 'upcoming' | 'live' | 'innings_break' | 'completed' | 'abandoned';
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
  awards?: {
    playerOfTheMatch: { name: string; teamShortName: string; reason: string };
    bestBatter: {
      name: string;
      teamShortName: string;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      strikeRate: number;
    };
    bestBowler: {
      name: string;
      teamShortName: string;
      wickets: number;
      runs: number;
      overs: string;
      economy: number;
    };
    mostSixes: { name: string; teamShortName: string; sixes: number; runs: number };
    superStriker: { name: string; teamShortName: string; strikeRate: number; runs: number; balls: number };
  };
  matchStats?: {
    totalRuns: number;
    totalWickets: number;
    totalFours: number;
    totalSixes: number;
    totalExtras: number;
    innings1RunRate: number;
    innings2RunRate: number;
  };
  resultText: string;
  scheduledAt: string;
  cycleNumber?: number;
}

export type StatsFormat = 'ALL' | 'T20' | 'ODI' | 'TEST';

export interface PlayerFormatStatLine {
  format: StatsFormat;
  matches: number;
  innings: number;
  runs: number;
  ballsFaced: number;
  highestScore: number;
  highestNotOut: boolean;
  battingAvg: number;
  strikeRate: number;
  fifties: number;
  hundreds: number;
  fours: number;
  sixes: number;
  overs: number;
  wickets: number;
  runsConceded: number;
  bowlingAvg: number;
  economy: number;
  bestBowlingWickets: number;
  bestBowlingRuns: number;
  bestBowling: string;
  threeWickets: number;
  fiveWickets: number;
  catches: number;
  stumpings: number;
}

export interface PlayerLivePerformance {
  matchId: string;
  matchTitle: string;
  format: MatchFormat;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  wickets: number;
  oversBowled: string;
  runsConceded: number;
}

export interface PlayerProfile {
  name: string;
  slug: string;
  teamShortName: string;
  teamName: string;
  teamColor: string;
  role: string;
  jerseyNumber: number;
  nationality: string;
  age: number;
  battingStyle: string;
  bowlingStyle: string;
  debutYear: number;
  bio: string;
  stats: {
    ALL: PlayerFormatStatLine;
    T20: PlayerFormatStatLine;
    ODI: PlayerFormatStatLine;
    TEST: PlayerFormatStatLine;
  };
  livePerformances: PlayerLivePerformance[];
}

export interface PlayerLeaderItem {
  name: string;
  teamShortName: string;
  teamName: string;
  teamColor: string;
  role: string;
  value: string;
  numericValue: number;
  subLabel: string;
}

export interface FormatLeadersResponse {
  format: StatsFormat;
  mostRuns: PlayerLeaderItem[];
  highestScore: PlayerLeaderItem[];
  mostWickets: PlayerLeaderItem[];
  bestBowling: PlayerLeaderItem[];
  mostSixes: PlayerLeaderItem[];
  bestStrikeRate: PlayerLeaderItem[];
  bestEconomy: PlayerLeaderItem[];
  mostHundreds: PlayerLeaderItem[];
  mostCatches: PlayerLeaderItem[];
}
