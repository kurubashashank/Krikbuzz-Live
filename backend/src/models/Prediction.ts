import mongoose, { Document, Schema, Types } from 'mongoose';

export type PredictionBucket = '0-5' | '6-10' | '11+';
export type PredictionStatus = 'pending' | 'scored';

export interface IPrediction extends Document {
  userId: Types.ObjectId;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  actualRuns: number | null;
  points: number;
  status: PredictionStatus;
  createdAt: Date;
}

const PredictionSchema = new Schema<IPrediction>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    matchId: { type: String, required: true },
    innings: { type: Number, enum: [1, 2, 3, 4], required: true },
    over: { type: Number, required: true, min: 0 },
    bucket: {
      type: String,
      enum: ['0-5', '6-10', '11+'],
      required: true,
    },
    actualRuns: { type: Number, default: null },
    points: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['pending', 'scored'],
      default: 'pending',
    },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

// One prediction per fan per over per innings per match
PredictionSchema.index({ userId: 1, matchId: 1, innings: 1, over: 1 }, { unique: true });
PredictionSchema.index({ matchId: 1, innings: 1, over: 1, status: 1 });
PredictionSchema.index({ matchId: 1, points: -1 });

export const Prediction = mongoose.model<IPrediction>('Prediction', PredictionSchema);
