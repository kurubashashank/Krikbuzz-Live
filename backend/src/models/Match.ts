import mongoose, { Document, Schema } from 'mongoose';

export interface ITeamInfo {
  name: string;
  shortName: string;
  color: string;
  players: string[];
  bowlingOrder: string[];
}

export interface IBatsmanStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  dismissalText?: string;
}

export interface IBowlerStat {
  name: string;
  legalBalls: number;
  runs: number;
  wickets: number;
}

export interface IFallOfWicket {
  wicketNumber: number;
  runs: number;
  overs: string;
  batsman: string;
  bowler: string;
  wicketType: string;
}

export interface IRecentBall {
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

export interface IMatch extends Document {
  matchId: string;
  title: string;
  format: MatchFormat;
  matchCategory: MatchCategory;
  seriesName?: string;
  seriesMatchLabel?: string;
  totalOvers: number;
  maxInnings: number;
  venue: string;
  city?: string;
  scheduledAt?: Date;
  tossWinner?: string;
  tossDecision?: 'bat' | 'bowl' | '';
  umpires?: string[];
  matchReferee?: string;
  playerOfTheMatch?: string;
  statusBanner?: string | null;
  featured?: boolean;
  isDeleted?: boolean;
  deletedAt?: Date | null;
  day?: number;
  session?: string;
  teams: ITeamInfo[];
  innings: number;
  battingTeamIndex: 0 | 1;
  bowlingTeamIndex: 0 | 1;
  status: 'upcoming' | 'live' | 'innings_break' | 'completed' | 'abandoned';
  currentScore: number;
  currentWickets: number;
  legalBalls: number;
  currentOver: number;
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
    batsmanStats?: IBatsmanStat[];
    bowlerStats?: IBowlerStat[];
    fallOfWickets?: IFallOfWicket[];
  } | null;
  striker: string;
  nonStriker: string;
  bowler: string;
  nextBatsmanIndex: number;
  nextBowlerIndex: number;
  partnership: {
    runs: number;
    balls: number;
    batsman1: string;
    batsman2: string;
  };
  batsmanStats: IBatsmanStat[];
  bowlerStats: IBowlerStat[];
  fallOfWickets: IFallOfWicket[];
  recentBalls: IRecentBall[];
  lastSeq: number;
  cycleNumber: number;
  simulatorPaused: boolean;
  resultText: string | null;
  createdAt: Date;
}

const MatchSchema = new Schema<IMatch>(
  {
    matchId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    format: { type: String, enum: ['T20', 'ODI', 'TEST'], default: 'T20' },
    matchCategory: {
      type: String,
      enum: ['International', 'League', 'Domestic', 'Women'],
      default: 'League',
    },
    seriesName: { type: String },
    seriesMatchLabel: { type: String },
    totalOvers: { type: Number, default: 20 },
    maxInnings: { type: Number, default: 2 },
    venue: { type: String, default: 'M. Chinnaswamy Stadium, Bengaluru' },
    city: { type: String, default: '' },
    scheduledAt: { type: Date, default: null },
    tossWinner: { type: String, default: '' },
    tossDecision: { type: String, enum: ['bat', 'bowl', ''], default: '' },
    umpires: { type: [String], default: [] },
    matchReferee: { type: String, default: '' },
    playerOfTheMatch: { type: String, default: '' },
    statusBanner: { type: String, default: null },
    featured: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
    day: { type: Number },
    session: { type: String },
    teams: [
      {
        name: { type: String, required: true },
        shortName: { type: String, required: true },
        color: { type: String, required: true },
        players: [{ type: String }],
        bowlingOrder: [{ type: String }],
      },
    ],
    innings: { type: Number, default: 1 },
    battingTeamIndex: { type: Number, enum: [0, 1], default: 0 },
    bowlingTeamIndex: { type: Number, enum: [0, 1], default: 1 },
    status: {
      type: String,
      enum: ['upcoming', 'live', 'innings_break', 'completed', 'abandoned'],
      default: 'live',
    },
    currentScore: { type: Number, default: 0 },
    currentWickets: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 },
    currentOver: { type: Number, default: 0 },
    target: { type: Number, default: null },
    extras: {
      wides: { type: Number, default: 0 },
      noBalls: { type: Number, default: 0 },
      byes: { type: Number, default: 0 },
      legByes: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
    },
    innings1Summary: {
      type: {
        teamName: String,
        shortName: String,
        score: Number,
        wickets: Number,
        overs: String,
        legalBalls: Number,
        extras: {
          wides: Number,
          noBalls: Number,
          byes: Number,
          legByes: Number,
          total: Number,
        },
        batsmanStats: [
          {
            name: String,
            runs: Number,
            balls: Number,
            fours: Number,
            sixes: Number,
            out: Boolean,
            dismissalText: String,
          },
        ],
        bowlerStats: [
          {
            name: String,
            legalBalls: Number,
            runs: Number,
            wickets: Number,
          },
        ],
        fallOfWickets: [
          {
            wicketNumber: Number,
            runs: Number,
            overs: String,
            batsman: String,
            bowler: String,
            wicketType: String,
          },
        ],
      },
      default: null,
    },
    striker: { type: String, default: '' },
    nonStriker: { type: String, default: '' },
    bowler: { type: String, default: '' },
    nextBatsmanIndex: { type: Number, default: 2 },
    nextBowlerIndex: { type: Number, default: 1 },
    partnership: {
      runs: { type: Number, default: 0 },
      balls: { type: Number, default: 0 },
      batsman1: { type: String, default: '' },
      batsman2: { type: String, default: '' },
    },
    batsmanStats: [
      {
        name: String,
        runs: { type: Number, default: 0 },
        balls: { type: Number, default: 0 },
        fours: { type: Number, default: 0 },
        sixes: { type: Number, default: 0 },
        out: { type: Boolean, default: false },
        dismissalText: { type: String, default: '' },
      },
    ],
    bowlerStats: [
      {
        name: String,
        legalBalls: { type: Number, default: 0 },
        runs: { type: Number, default: 0 },
        wickets: { type: Number, default: 0 },
      },
    ],
    fallOfWickets: [
      {
        wicketNumber: Number,
        runs: Number,
        overs: String,
        batsman: String,
        bowler: String,
        wicketType: String,
      },
    ],
    recentBalls: [
      {
        seq: Number,
        over: Number,
        ball: Number,
        runs: Number,
        wicket: Boolean,
        extraType: { type: String, default: null },
        label: String,
      },
    ],
    lastSeq: { type: Number, default: 0 },
    cycleNumber: { type: Number, default: 1 },
    simulatorPaused: { type: Boolean, default: false },
    resultText: { type: String, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export const Match = mongoose.model<IMatch>('Match', MatchSchema);
