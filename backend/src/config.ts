import crypto from 'crypto';
import path from 'path';
import dotenv from 'dotenv';
import { logger } from './logger';

dotenv.config();

const isUsableSecret = (v?: string) => !!v && v.trim().length >= 16;

export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT || 5001),
  siteUrl: (process.env.SITE_URL || 'https://recetario.traskiloner.com').replace(/\/+$/, ''),
  trustProxy: process.env.TRUST_PROXY || 'loopback, linklocal, uniquelocal',
  corsOrigins: (
    process.env.CORS_ORIGINS ||
    'https://recetario.traskiloner.com,http://localhost:4081,http://localhost:5173,http://localhost'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL || '30m',
  refreshTokenTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS || 180),
  uploadsDir: process.env.UPLOADS_DIR || path.resolve(__dirname, '../uploads'),
};

export const secrets = {
  jwt: process.env.NODE_ENV === 'test' ? 'test_jwt_secret_key_for_vitest_only_12345' : '',
};

interface SettingsStore {
  get(key: string): Promise<string | null>;
  setIfAbsent(key: string, value: string): Promise<string>;
}

export async function loadSecrets(store: SettingsStore) {
  if (isUsableSecret(process.env.JWT_SECRET)) {
    secrets.jwt = process.env.JWT_SECRET!.trim();
    return;
  }
  const existing = await store.get('jwt_secret');
  if (existing) {
    secrets.jwt = existing;
    return;
  }
  const generated = crypto.randomBytes(64).toString('base64url');
  secrets.jwt = await store.setIfAbsent('jwt_secret', generated);
  logger.info('Generated and persisted a new JWT signing secret in app_settings');
}

export function setSecretsForTesting(jwtSecret: string) {
  secrets.jwt = jwtSecret;
}
