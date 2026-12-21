import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middleware/auth';
import { ChatMessage } from '../models/ChatMessage';
import { Match } from '../models/Match';
import { moderateChatMessage } from '../services/aiService';
import { wsManager } from '../services/wsManager';
import { NotFoundError, RateLimitError, UnprocessableEntityError } from '../utils/errors';

// Sliding window rate limiter: max 5 messages per user in any 10-second window
const userMessageTimestamps = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 10_000;
const RATE_LIMIT_MAX = 5;

export function clearChatRateLimits(): void {
  userMessageTimestamps.clear();
}

function checkRateLimit(userId: string): void {
  const now = Date.now();
  const timestamps = userMessageTimestamps.get(userId) || [];
  const recent = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);

  if (recent.length >= RATE_LIMIT_MAX) {
    userMessageTimestamps.set(userId, recent);
    throw new RateLimitError('Rate limit exceeded: maximum 5 messages per 10 seconds');
  }

  recent.push(now);
  userMessageTimestamps.set(userId, recent);
}

function sanitizeText(raw: string): string {
  return raw
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const chatSchema = z.object({
  text: z
    .string()
    .transform((s) => s.trim())
    .refine((s) => s.length >= 1, 'Message cannot be empty')
    .refine((s) => s.length <= 500, 'Message cannot exceed 500 characters'),
});

export async function postChatMessage(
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

    const user = req.user!;
    checkRateLimit(user._id);

    const { text } = req.body as z.infer<typeof chatSchema>;
    const sanitized = sanitizeText(text);
    if (!sanitized) {
      throw new UnprocessableEntityError('Message cannot be empty after sanitization');
    }

    const moderation = await moderateChatMessage(sanitized);
    if (!moderation.allowed) {
      throw new UnprocessableEntityError(
        moderation.reason || 'Message rejected by moderation'
      );
    }

    const saved = await ChatMessage.create({
      userId: user._id,
      userName: user.name,
      matchId,
      text: sanitized,
      timestamp: new Date(),
    });

    const payload = {
      _id: saved._id.toString(),
      userId: user._id,
      userName: saved.userName,
      matchId: saved.matchId,
      text: saved.text,
      timestamp: saved.timestamp.toISOString(),
    };

    wsManager.broadcastEvent(matchId, { type: 'chat', data: payload });

    res.status(201).json({ message: payload });
  } catch (err) {
    next(err);
  }
}

export async function getChatHistory(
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

    const messages = await ChatMessage.find({ matchId })
      .sort({ timestamp: -1 })
      .limit(50)
      .lean();

    res.status(200).json({ messages: messages.reverse() });
  } catch (err) {
    next(err);
  }
}
