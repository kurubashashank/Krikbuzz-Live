import http from 'http';
import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/db';
import { env } from './config/env';
import {
  ensureDefaultAdmin,
  ensureDemoChatMessages,
  ensureDemoFan,
  ensureDemoMatch,
  ensureDemoPredictions,
} from './services/matchSeed';
import { simulatorService } from './services/simulatorService';
import { wsManager } from './services/wsManager';
import { logger } from './utils/logger';

async function bootstrap(): Promise<void> {
  await connectDatabase();
  await ensureDefaultAdmin();
  await ensureDemoFan();
  await ensureDemoMatch();
  await ensureDemoChatMessages();
  await ensureDemoPredictions();

  const app = createApp();
  const server = http.createServer(app);

  wsManager.init(server);

  server.listen(env.PORT, () => {
    logger.info(`Krikbuzz Live backend listening on port ${env.PORT}`);
    if (env.SIMULATOR_AUTO_START && env.SIMULATOR_ENABLED) {
      simulatorService.start();
    }
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    simulatorService.stop();
    await wsManager.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Fatal startup error', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
