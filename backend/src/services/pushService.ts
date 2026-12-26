import webpush from 'web-push';
import { env } from '../config/env';
import { PushSubscription } from '../models/PushSubscription';
import { logger } from '../utils/logger';

let vapidConfigured = false;

function ensureVapidConfigured(): boolean {
  if (vapidConfigured) return true;
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    return false;
  }
  webpush.setVapidDetails(
    env.VAPID_SUBJECT || 'mailto:admin@krikbuzz.live',
    env.VAPID_PUBLIC_KEY,
    env.VAPID_PRIVATE_KEY
  );
  vapidConfigured = true;
  return true;
}

export function isWebPushEnabled(): boolean {
  return Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
}

export async function sendWicketPushNotifications(params: {
  matchId: string;
  batsman: string;
  score: string;
}): Promise<void> {
  if (!ensureVapidConfigured()) return;

  try {
    const subs = await PushSubscription.find({
      $or: [{ matchId: params.matchId }, { matchId: 'all' }],
    }).lean();
    if (subs.length === 0) return;

    const payload = JSON.stringify({
      title: 'Krikbuzz Live • Wicket!',
      body: `Wicket! ${params.batsman} out — ${params.score}`,
      matchId: params.matchId,
      url: '/live',
    });

    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: sub.keys },
            payload
          );
        } catch (err: unknown) {
          const statusCode = (err as { statusCode?: number }).statusCode;
          if (statusCode === 404 || statusCode === 410) {
            await PushSubscription.deleteOne({ endpoint: sub.endpoint });
          } else {
            logger.warn('Web Push send failed', {
              endpoint: sub.endpoint.slice(0, 48),
              statusCode,
            });
          }
        }
      })
    );
  } catch (err) {
    logger.warn('sendWicketPushNotifications error', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
