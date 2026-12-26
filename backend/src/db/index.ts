import { Pool } from 'pg';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { exec } from 'child_process';
import { promisify } from 'util';
import { logger } from '../logger';
import { loadSecrets } from '../config';
import { ensureDefaultCategories, ensureDefaultSettings } from './seed';

dotenv.config();

const execAsync = promisify(exec);

let connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  const user = process.env.DB_USER || 'postgres';
  const password = process.env.DB_PASSWORD || 'postgres_pass';
  const host = process.env.DB_HOST || 'localhost';
  const port = process.env.DB_PORT || '5432';
  const database = process.env.DB_NAME || 'recetario';
  connectionString = `postgresql://${user}:${password}@${host}:${port}/${database}?schema=public`;
}
process.env.DATABASE_URL = connectionString;

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function runAutoMigrations() {
  logger.info('Checking PostgreSQL schema migration state...');
  const { stdout, stderr } = await execAsync('npx prisma migrate deploy', {
    env: process.env,
  });
  if (stdout) logger.info(stdout.trim());
  if (stderr && !stderr.includes('Prisma schema loaded')) {
    logger.warn(stderr.trim());
  }
  logger.info('Prisma migrations deployed cleanly.');
}

export async function initDb() {
  let retries = 12;
  while (retries > 0) {
    try {
      await pool.query('SELECT NOW()');
      logger.info('Connected to PostgreSQL');
      break;
    } catch {
      logger.warn(`Waiting for PostgreSQL... (${retries} retries left)`);
      retries -= 1;
      await sleep(2500);
    }
  }

  if (retries === 0) {
    throw new Error('Could not connect to PostgreSQL after multiple attempts');
  }

  await runAutoMigrations();

  await loadSecrets({
    async get(key: string) {
      const s = await prisma.appSetting.findUnique({ where: { key } });
      return s ? s.value : null;
    },
    async setIfAbsent(key: string, value: string) {
      const existing = await prisma.appSetting.findUnique({ where: { key } });
      if (existing) return existing.value;
      try {
        const created = await prisma.appSetting.create({ data: { key, value } });
        return created.value;
      } catch {
        const found = await prisma.appSetting.findUnique({ where: { key } });
        return found ? found.value : value;
      }
    },
  });

  await ensureDefaultSettings(prisma);
  await ensureDefaultCategories(prisma);

  // Clean up expired refresh tokens
  await prisma.refreshToken
    .deleteMany({ where: { expires_at: { lt: new Date() } } })
    .catch(() => undefined);
}

export { prisma, pool };
export default prisma;
