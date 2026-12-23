import mongoose, { Document, Schema } from 'mongoose';

export type ExtraType = 'wide' | 'no_ball' | 'bye' | 'leg_bye' | null;
export type WicketType = 'bowled' | 'caught' | 'lbw' | 'run_out' | 'stumped' | null;

export interface IBall extends Document {
  matchId: string;
  innings: number;
  seq: number;
  over: number;
  ball: number;
  isLegal: boolean;
  runs: number;
  batRuns: number;
  extras: number;
  extraType: ExtraType;
  wicket: boolean;
  wicketType: WicketType;
  batsman: string;
  bowler: string;
  commentary: string;
  timestamp: Date;
}

const BallSchema = new Schema<IBall>(
  {
    matchId: { type: String, required: true },
    innings: { type: Number, enum: [1, 2, 3, 4], required: true },
    seq: { type: Number, required: true },
    over: { type: Number, required: true },
    ball: { type: Number, required: true },
    isLegal: { type: Boolean, required: true, default: true },
    runs: { type: Number, required: true, min: 0 },
    batRuns: { type: Number, required: true, min: 0 },
    extras: { type: Number, required: true, min: 0, default: 0 },
    extraType: {
      type: String,
      enum: ['wide', 'no_ball', 'bye', 'leg_bye', null],
      default: null,
    },
    wicket: { type: Boolean, required: true, default: false },
    wicketType: {
      type: String,
      enum: ['bowled', 'caught', 'lbw', 'run_out', 'stumped', null],
      default: null,
    },
    batsman: { type: String, required: true },
    bowler: { type: String, required: true },
    commentary: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

BallSchema.index({ matchId: 1, seq: 1 }, { unique: true });
BallSchema.index({ matchId: 1, innings: 1, over: 1 });

export const Ball = mongoose.model<IBall>('Ball', BallSchema);
