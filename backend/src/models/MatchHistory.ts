import mongoose, { Document, Schema } from 'mongoose';

export interface IMatchHistory extends Document {
  matchId: string;
  title: string;
  category: 'upcoming' | 'completed';
  team1: { name: string; shortName: string; color: string; score?: string };
  team2: { name: string; shortName: string; color: string; score?: string };
  resultText: string;
  scheduledAt: Date;
  cycleNumber?: number;
  createdAt: Date;
}

const MatchHistorySchema = new Schema<IMatchHistory>(
  {
    matchId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    category: { type: String, enum: ['upcoming', 'completed'], required: true },
    team1: {
      name: String,
      shortName: String,
      color: String,
      score: String,
    },
    team2: {
      name: String,
      shortName: String,
      color: String,
      score: String,
    },
    resultText: { type: String, required: true },
    scheduledAt: { type: Date, default: Date.now },
    cycleNumber: { type: Number },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export const MatchHistory = mongoose.model<IMatchHistory>('MatchHistory', MatchHistorySchema);
