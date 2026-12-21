import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middleware/auth';
import { Match } from '../models/Match';
import { Prediction } from '../models/Prediction';
import { getMatchLeaderboard, submitPrediction } from '../services/predictionService';
import { NotFoundError } from '../utils/errors';

export const predictionSchema = z.object({
  innings: z.union([z.literal(1), z.literal(2)]),
  over: z.number().int().min(0),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

export async function createPrediction(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const { innings, over, bucket } = req.body as z.infer<typeof predictionSchema>;

    const prediction = await submitPrediction({
      userId: req.user!._id,
      matchId,
      innings,
      over,
      bucket,
    });

    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
}

export async function getUserPredictions(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const matchExists = await Match.exists({ matchId });
    if (!matchExists) {
      throw new NotFoundError('Match not found');
    }

    const predictions = await Prediction.find({
      userId: req.user!._id,
      matchId,
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.status(200).json({ predictions });
  } catch (err) {
    next(err);
  }
}

export async function getLeaderboard(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const matchExists = await Match.exists({ matchId });
    if (!matchExists) {
      throw new NotFoundError('Match not found');
    }

    const leaderboard = await getMatchLeaderboard(matchId);
    res.status(200).json({ leaderboard });
  } catch (err) {
    next(err);
  }
}
