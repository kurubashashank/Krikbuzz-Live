import mongoose from 'mongoose';
import { Ball } from '../models/Ball';
import { Match } from '../models/Match';
import { IPrediction, Prediction, PredictionBucket } from '../models/Prediction';
import { wsManager } from './wsManager';
import { ConflictError, NotFoundError, ValidationError } from '../utils/errors';

const BUCKET_ORDER: PredictionBucket[] = ['0-5', '6-10', '11+'];

export function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function calculatePredictionPoints(
  predicted: PredictionBucket,
  actualRuns: number
): number {
  const actualBucket = getBucketForRuns(actualRuns);
  const diff = Math.abs(BUCKET_ORDER.indexOf(predicted) - BUCKET_ORDER.indexOf(actualBucket));
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

export async function submitPrediction(params: {
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
}): Promise<IPrediction> {
  const match = await Match.findOne({ matchId: params.matchId });
  if (!match) {
    throw new NotFoundError('Match not found');
  }

  if (params.over < 0 || params.over >= match.totalOvers) {
    throw new ValidationError(`Over must be between 0 and ${match.totalOvers - 1}`);
  }

  if (match.status === 'completed') {
    throw new ValidationError('Match is already completed');
  }

  // Lock predictions once the innings has passed or the over has started
  if (params.innings < match.innings) {
    throw new ValidationError('Predictions are locked for completed innings');
  }
  if (params.innings === match.innings && params.over <= match.currentOver) {
    throw new ValidationError(`Predictions are locked for over ${params.over} (already started)`);
  }

  try {
    const prediction = await Prediction.create({
      userId: new mongoose.Types.ObjectId(params.userId),
      matchId: params.matchId,
      innings: params.innings,
      over: params.over,
      bucket: params.bucket,
      status: 'pending',
      points: 0,
    });
    return prediction;
  } catch (err) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: number }).code === 11000
    ) {
      throw new ConflictError('You have already submitted a prediction for this over');
    }
    throw err;
  }
}

export async function scoreCompletedOver(
  matchId: string,
  innings: number,
  over: number
): Promise<number> {
  const pending = await Prediction.find({
    matchId,
    innings,
    over,
    status: 'pending',
  }).lean();

  if (pending.length === 0) return 0;

  const overBalls = await Ball.find({ matchId, innings, over }).lean();
  if (overBalls.length === 0) return 0;

  const actualRuns = overBalls.reduce((sum, b) => sum + b.runs, 0);
  let scoredCount = 0;

  for (const pred of pending) {
    const points = calculatePredictionPoints(pred.bucket, actualRuns);
    // Atomic status transition guarantees idempotency (never double-scores)
    const updated = await Prediction.findOneAndUpdate(
      { _id: pred._id, status: 'pending' },
      {
        $set: {
          actualRuns,
          points,
          status: 'scored',
        },
      },
      { new: true }
    );
    if (updated) {
      scoredCount++;
      wsManager.broadcastGlobal({
        type: 'prediction_scored',
        userId: pred.userId.toString(),
        matchId,
        innings,
        over,
        points,
        actualRuns,
      });
    }
  }

  return scoredCount;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
}

export async function getMatchLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
  const rows = await Prediction.aggregate([
    { $match: { matchId } },
    {
      $group: {
        _id: '$userId',
        totalPoints: { $sum: '$points' },
        correctPredictions: {
          $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] },
        },
        totalPredictions: { $sum: 1 },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'user',
      },
    },
    { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        userId: { $toString: '$_id' },
        name: { $ifNull: ['$user.name', 'Cricket Fan'] },
        totalPoints: 1,
        correctPredictions: 1,
        totalPredictions: 1,
      },
    },
    { $sort: { totalPoints: -1, correctPredictions: -1, name: 1 } },
    { $limit: 100 },
  ]);

  return rows.map((row, idx) => ({
    rank: idx + 1,
    userId: row.userId,
    name: row.name,
    totalPoints: row.totalPoints,
    correctPredictions: row.correctPredictions,
    totalPredictions: row.totalPredictions,
  }));
}
