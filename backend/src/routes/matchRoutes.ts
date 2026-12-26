import { Router } from 'express';
import { askMatch, askSchema } from '../controllers/askController';
import { chatSchema, getChatHistory, postChatMessage } from '../controllers/chatController';
import {
  getFormatStandings,
  getInningsSummary,
  getMatchBalls,
  getMatchHistory,
  getMatchHistoryDetail,
  getPlayerDetail,
  getPlayerLeaders,
  getPublicConfig,
  getSeriesDetail,
  getSeriesList,
  listMatches,
  listPlayers,
  simulateMatch,
  simulateSchema,
} from '../controllers/matchController';
import {
  createPrediction,
  getLeaderboard,
  getUserPredictions,
  predictionSchema,
} from '../controllers/predictionController';
import { optionalAuth, requireAdmin, requireAuth } from '../middleware/auth';
import { createIpRateLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';

const router = Router();
const askRateLimiter = createIpRateLimiter({
  windowMs: 60_000,
  maxRequests: 40,
  message: 'Ask the Match rate limit reached. Please wait a moment.',
});

router.get('/', listMatches);
router.get('/config', getPublicConfig);
router.get('/standings', getFormatStandings);
router.get('/players/leaders', getPlayerLeaders);
router.get('/players/:playerName', getPlayerDetail);
router.get('/players', listPlayers);
router.get('/series', getSeriesList);
router.get('/series/:seriesId', getSeriesDetail);
router.get('/history', getMatchHistory);
router.get('/history/:matchId', getMatchHistoryDetail);
router.get('/:id/balls', getMatchBalls);
router.get('/:id/innings-summary', getInningsSummary);
router.post('/:id/simulate', requireAuth, requireAdmin, validateBody(simulateSchema), simulateMatch);

router.post('/:id/predictions', requireAuth, validateBody(predictionSchema), createPrediction);
router.get('/:id/predictions', requireAuth, getUserPredictions);
router.get('/:id/leaderboard', getLeaderboard);

router.post('/:id/chat', requireAuth, validateBody(chatSchema), postChatMessage);
router.get('/:id/chat', getChatHistory);

router.post('/:id/ask', askRateLimiter, optionalAuth, validateBody(askSchema), askMatch);

export default router;
