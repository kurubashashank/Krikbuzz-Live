import mongoose, { Document, Schema } from 'mongoose';
import { IBatsmanStat, IBowlerStat, IFallOfWicket } from './Match';

export interface ISquadMember {
  name: string;
  role: string;
}

export interface ITeamStaff {
  headCoach: string;
  mentor: string;
  battingCoach: string;
  bowlingCoach: string;
  physiotherapist: string;
  teamManager: string;
}

export interface IInningsScorecard {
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
  batsmanStats: IBatsmanStat[];
  bowlerStats: IBowlerStat[];
  fallOfWickets: IFallOfWicket[];
}

export interface IGroundUpdate {
  time: string;
  text: string;
}

export interface IMatchHistory extends Document {
  matchId: string;
  title: string;
  category: 'upcoming' | 'completed';
  format: 'T20' | 'ODI' | 'TEST';
  matchCategory: 'International' | 'League' | 'Domestic' | 'Women';
  venue: string;
  playerOfTheMatch?: string;
  team1: {
    name: string;
    shortName: string;
    color: string;
    score?: string;
    squad: ISquadMember[];
    staff: ITeamStaff;
  };
  team2: {
    name: string;
    shortName: string;
    color: string;
    score?: string;
    squad: ISquadMember[];
    staff: ITeamStaff;
  };
  groundUpdates: IGroundUpdate[];
  scorecard?: {
    innings1: IInningsScorecard;
    innings2: IInningsScorecard;
  };
  resultText: string;
  scheduledAt: Date;
  cycleNumber?: number;
  createdAt: Date;
}

const InningsScorecardSchema = new Schema(
  {
    teamName: String,
    shortName: String,
    score: Number,
    wickets: Number,
    overs: String,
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
  { _id: false }
);

const TeamDetailSchema = new Schema(
  {
    name: String,
    shortName: String,
    color: String,
    score: String,
    squad: [{ name: String, role: String, _id: false }],
    staff: {
      headCoach: String,
      mentor: String,
      battingCoach: String,
      bowlingCoach: String,
      physiotherapist: String,
      teamManager: String,
    },
  },
  { _id: false }
);

const MatchHistorySchema = new Schema<IMatchHistory>(
  {
    matchId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    category: { type: String, enum: ['upcoming', 'completed'], required: true },
    format: { type: String, enum: ['T20', 'ODI', 'TEST'], default: 'T20' },
    matchCategory: {
      type: String,
      enum: ['International', 'League', 'Domestic', 'Women'],
      default: 'League',
    },
    venue: { type: String, default: 'Krikbuzz National Stadium' },
    playerOfTheMatch: { type: String },
    team1: TeamDetailSchema,
    team2: TeamDetailSchema,
    groundUpdates: [{ time: String, text: String, _id: false }],
    scorecard: {
      innings1: InningsScorecardSchema,
      innings2: InningsScorecardSchema,
    },
    resultText: { type: String, required: true },
    scheduledAt: { type: Date, default: Date.now },
    cycleNumber: { type: Number },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export const MatchHistory = mongoose.model<IMatchHistory>('MatchHistory', MatchHistorySchema);
