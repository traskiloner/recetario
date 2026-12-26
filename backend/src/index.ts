import fs from 'fs/promises';
import { createApp } from './app';
import { config } from './config';
import { initDb } from './db';
import { logger } from './logger';

async function start() {
  try {
    await fs.mkdir(config.uploadsDir, { recursive: true });
    await initDb();

    const app = createApp();
    app.listen(config.port, '0.0.0.0', () => {
      logger.info(`Recetario Backend listening on port ${config.port} (${config.nodeEnv})`);
    });
  } catch (err) {
    logger.error({ err }, 'Fatal error starting Recetario backend');
    process.exit(1);
  }
}

start();
