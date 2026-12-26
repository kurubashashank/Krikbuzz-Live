import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { AuthenticatedRequest, optionalAuth } from '../middleware/auth';
import { PushSubscription } from '../models/PushSubscription';
import { isWebPushEnabled } from '../services/pushService';

const router = Router();

router.get('/vapid-public-key', (_req: Request, res: Response) => {
  res.status(200).json({
    enabled: isWebPushEnabled(),
    publicKey: env.VAPID_PUBLIC_KEY || null,
  });
});

const subscribeSchema = z.object({
  subscription: z.object({
    endpoint: z.string().url(),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  }),
  matchId: z.string().default('all'),
});

router.post('/subscribe', optionalAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const body = subscribeSchema.parse(req.body);
    await PushSubscription.findOneAndUpdate(
      { endpoint: body.subscription.endpoint },
      {
        $set: {
          endpoint: body.subscription.endpoint,
          keys: body.subscription.keys,
          matchId: body.matchId || 'all',
          userId: req.user?._id || null,
        },
      },
      { upsert: true, new: true }
    );
    res.status(201).json({
      subscribed: true,
      webPushConfigured: isWebPushEnabled(),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
