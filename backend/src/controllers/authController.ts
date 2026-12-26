import { NextFunction, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User';
import { Prediction } from '../models/Prediction';
import { AuthenticatedRequest, signAuthToken } from '../middleware/auth';
import { getMatchLeaderboard } from '../services/predictionService';
import { ConflictError, UnauthorizedError } from '../utils/errors';
import mongoose from 'mongoose';

export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export async function signup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, email, password } = req.body as z.infer<typeof signupSchema>;

    const existing = await User.findOne({ email });
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: 'fan',
    });

    const authUser = {
      _id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    };
    const token = signAuthToken(authUser);

    res.status(201).json({ token, user: authUser });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email, password } = req.body as z.infer<typeof loginSchema>;

    const user = await User.findOne({ email });
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (user.disabled) {
      throw new UnauthorizedError('This account has been disabled by an administrator');
    }

    const authUser = {
      _id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    };
    const token = signAuthToken(authUser);

    res.status(200).json({ token, user: authUser });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = req.user!;
    const matchId = typeof req.query.matchId === 'string' && req.query.matchId.trim()
      ? req.query.matchId.trim()
      : 'demo';

    const userObjectId = new mongoose.Types.ObjectId(user._id);
    const [allStats, matchAgg, leaderboard] = await Promise.all([
      Prediction.aggregate([
        { $match: { userId: userObjectId } },
        {
          $group: {
            _id: '$userId',
            totalPoints: { $sum: '$points' },
            totalPredictions: { $sum: 1 },
            correctPredictions: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } },
            pendingPredictions: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
            scoredPredictions: { $sum: { $cond: [{ $eq: ['$status', 'scored'] }, 1, 0] } },
          },
        },
      ]),
      Prediction.aggregate([
        { $match: { userId: userObjectId, matchId } },
        {
          $group: {
            _id: '$userId',
            totalPoints: { $sum: '$points' },
            totalPredictions: { $sum: 1 },
            correctPredictions: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } },
            pendingPredictions: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
            scoredPredictions: { $sum: { $cond: [{ $eq: ['$status', 'scored'] }, 1, 0] } },
          },
        },
      ]),
      getMatchLeaderboard(matchId),
    ]);

    const summary = allStats[0] || {
      totalPoints: 0,
      totalPredictions: 0,
      correctPredictions: 0,
      pendingPredictions: 0,
      scoredPredictions: 0,
    };
    const matchSummary = matchAgg[0] || {
      totalPoints: 0,
      totalPredictions: 0,
      correctPredictions: 0,
      pendingPredictions: 0,
      scoredPredictions: 0,
    };
    const lbEntry = leaderboard.find((r) => r.userId === user._id);

    res.status(200).json({
      user,
      stats: {
        totalPoints: summary.totalPoints,
        totalPredictions: summary.totalPredictions,
        correctPredictions: summary.correctPredictions,
        pendingPredictions: summary.pendingPredictions,
        scoredPredictions: summary.scoredPredictions,
      },
      matchStats: {
        matchId,
        rank: lbEntry?.rank ?? null,
        totalPoints: lbEntry?.totalPoints ?? matchSummary.totalPoints,
        totalPredictions: lbEntry?.totalPredictions ?? matchSummary.totalPredictions,
        correctPredictions: lbEntry?.correctPredictions ?? matchSummary.correctPredictions,
        pendingPredictions: matchSummary.pendingPredictions,
        scoredPredictions: matchSummary.scoredPredictions,
      },
    });
  } catch (err) {
    next(err);
  }
}
