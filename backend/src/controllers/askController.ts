import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { Match } from '../models/Match';
import { answerMatchQuestion } from '../services/aiService';
import { NotFoundError } from '../utils/errors';

export const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Question must be at least 2 characters')
    .max(300, 'Question cannot exceed 300 characters'),
});

export async function askMatch(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const matchId = String(req.params.id);
    const matchExists = await Match.exists({ matchId });
    if (!matchExists) {
      throw new NotFoundError('Match not found');
    }

    const { question } = req.body as z.infer<typeof askSchema>;
    const answer = await answerMatchQuestion(matchId, question);

    res.status(200).json({ answer });
  } catch (err) {
    next(err);
  }
}
