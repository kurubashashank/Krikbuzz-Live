import { NextFunction, Request, Response } from 'express';

interface WindowBucket {
  timestamps: number[];
}

/**
 * Lightweight sliding-window per-IP rate limiter for auth and AI endpoints.
 * Disabled in `NODE_ENV === 'test'` unless explicitly enabled so automated test suites
 * running multiple scenarios from ::1 are never falsely throttled.
 */
export function createIpRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message?: string;
  skipInTest?: boolean;
}) {
  const buckets = new Map<string, WindowBucket>();
  const { windowMs, maxRequests, message = 'Too many requests, please try again later.', skipInTest = true } = options;

  return (req: Request, res: Response, next: NextFunction): void => {
    if (skipInTest && process.env.NODE_ENV === 'test') {
      return next();
    }

    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - windowMs;
    const entry = buckets.get(ip) || { timestamps: [] };
    entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

    if (entry.timestamps.length >= maxRequests) {
      res.status(429).json({
        error: message,
        code: 'RATE_LIMIT_EXCEEDED',
      });
      return;
    }

    entry.timestamps.push(now);
    buckets.set(ip, entry);

    // Periodic cleanup to avoid unbounded memory growth
    if (buckets.size > 5000) {
      for (const [k, v] of buckets.entries()) {
        if (v.timestamps.every((t) => t <= cutoff)) {
          buckets.delete(k);
        }
      }
    }

    next();
  };
}
