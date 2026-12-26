import { Router } from 'express';
import { getMe, login, loginSchema, signup, signupSchema } from '../controllers/authController';
import { requireAuth } from '../middleware/auth';
import { createIpRateLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';

const router = Router();
const authRateLimiter = createIpRateLimiter({
  windowMs: 60_000,
  maxRequests: 25,
  message: 'Too many authentication attempts. Please wait a minute and try again.',
});

router.post('/signup', authRateLimiter, validateBody(signupSchema), signup);
router.post('/login', authRateLimiter, validateBody(loginSchema), login);
router.get('/me', requireAuth, getMe);

export default router;
