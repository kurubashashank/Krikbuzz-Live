import { MongoMemoryServer } from 'mongodb-memory-server';

async function startLocalDev() {
  const mongod = await MongoMemoryServer.create({
    instance: { launchTimeout: 30000 },
  });
  const uri = mongod.getUri();

  process.env.NODE_ENV = 'development';
  process.env.PORT = process.env.PORT || '4000';
  process.env.MONGODB_URI = uri;
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'local-dev-jwt-secret-key-32-chars!';
  process.env.ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@krikbuzz.live';
  process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'AdminPassword123!';
  process.env.CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';
  process.env.SIMULATOR_INTERVAL_MS = process.env.SIMULATOR_INTERVAL_MS || '3000';
  process.env.SIMULATOR_AUTO_START = 'true';

  console.log(`[devLocal] Started in-memory MongoDB at ${uri}`);
  await import('./server');
}

startLocalDev().catch((err) => {
  console.error('[devLocal] Failed to start:', err);
  process.exit(1);
});
