import { Router } from 'express';
import {
  clearAdminMatchChat,
  controlLiveMatch,
  createAdminMatch,
  deleteAdminChatMessage,
  deleteAdminPlayer,
  deleteAdminTeam,
  duplicateAdminMatch,
  editAdminBallCommentary,
  featureAdminMatch,
  getAdminAuditLogs,
  getAdminDashboard,
  getAdminMatchCommentary,
  getAdminSettings,
  listAdminChatMessages,
  listAdminMatches,
  listAdminPlayers,
  listAdminPredictions,
  listAdminSeriesAndStandings,
  listAdminTeams,
  listAdminUsers,
  muteAdminUser,
  permanentDeleteAdminMatch,
  recalculateMatchPredictions,
  resetMatchLeaderboard,
  restoreAdminMatch,
  sendAdminAnnouncement,
  softDeleteAdminMatch,
  triggerTestWicketNotification,
  updateAdminMatch,
  updateAdminSettings,
  updateAdminUser,
  updateMatchSquads,
  upsertAdminPlayer,
  upsertAdminSeries,
  upsertAdminStandingOverride,
  upsertAdminTeam,
  voidOverPredictions,
} from '../controllers/adminController';
import { requireAdmin, requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth, requireAdmin);

router.get('/dashboard', getAdminDashboard);

router.get('/matches', listAdminMatches);
router.post('/matches', createAdminMatch);
router.patch('/matches/:id', updateAdminMatch);
router.delete('/matches/:id', softDeleteAdminMatch);
router.delete('/matches/:id/permanent', permanentDeleteAdminMatch);
router.post('/matches/:id/restore', restoreAdminMatch);
router.post('/matches/:id/duplicate', duplicateAdminMatch);
router.post('/matches/:id/feature', featureAdminMatch);
router.post('/matches/:id/control', controlLiveMatch);
router.put('/matches/:id/squads', updateMatchSquads);
router.get('/matches/:id/commentary', getAdminMatchCommentary);
router.delete('/matches/:id/chat', clearAdminMatchChat);

router.get('/teams', listAdminTeams);
router.post('/teams', upsertAdminTeam);
router.delete('/teams/:shortName', deleteAdminTeam);

router.get('/players', listAdminPlayers);
router.post('/players', upsertAdminPlayer);
router.delete('/players/:name', deleteAdminPlayer);

router.get('/series', listAdminSeriesAndStandings);
router.post('/series', upsertAdminSeries);
router.put('/standings', upsertAdminStandingOverride);

router.patch('/balls/:ballId', editAdminBallCommentary);

router.get('/chat', listAdminChatMessages);
router.delete('/chat/:messageId', deleteAdminChatMessage);

router.get('/predictions', listAdminPredictions);
router.post('/predictions/void-over', voidOverPredictions);
router.post('/predictions/recalculate', recalculateMatchPredictions);
router.post('/leaderboard/reset', resetMatchLeaderboard);

router.get('/users', listAdminUsers);
router.patch('/users/:userId', updateAdminUser);
router.post('/users/:userId/mute', muteAdminUser);

router.post('/notifications/announce', sendAdminAnnouncement);
router.post('/notifications/test-wicket', triggerTestWicketNotification);

router.get('/audit-logs', getAdminAuditLogs);

router.get('/settings', getAdminSettings);
router.put('/settings', updateAdminSettings);

export default router;
