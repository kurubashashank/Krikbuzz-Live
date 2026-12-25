import { Router } from 'express';
import { askMatch, askSchema } from '../controllers/askController';
import { chatSchema, getChatHistory, postChatMessage } from '../controllers/chatController';
import {
  getFormatStandings,
  getMatchBalls,
  getMatchHistory,
  getMatchHistoryDetail,
  getSeriesDetail,
  getSeriesList,
  listMatches,
  simulateMatch,
  simulateSchema,
} from '../controllers/matchController';
import {
  createPrediction,
  getLeaderboard,
  getUserPredictions,
  predictionSchema,
} from '../controllers/predictionController';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

router.get('/', listMatches);
router.get('/standings', getFormatStandings);
router.get('/series', getSeriesList);
router.get('/series/:seriesId', getSeriesDetail);
router.get('/history', getMatchHistory);
router.get('/history/:matchId', getMatchHistoryDetail);
router.get('/:id/balls', getMatchBalls);
router.post('/:id/simulate', requireAuth, requireAdmin, validateBody(simulateSchema), simulateMatch);

router.post('/:id/predictions', requireAuth, validateBody(predictionSchema), createPrediction);
router.get('/:id/predictions', requireAuth, getUserPredictions);
router.get('/:id/leaderboard', getLeaderboard);

router.post('/:id/chat', requireAuth, validateBody(chatSchema), postChatMessage);
router.get('/:id/chat', getChatHistory);

router.post('/:id/ask', validateBody(askSchema), askMatch);

export default router;
