import crypto from 'crypto';
import prisma from '../db';
import { secrets } from '../config';

const DB_KEY_NAME = 'gemini_api_key_enc';

function deriveAesKey(): Buffer {
  return crypto.createHash('sha256').update(secrets.jwt || 'fallback_dev_secret').digest();
}

export function encryptSecretValue(plainText: string): string {
  const key = deriveAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

export function decryptSecretValue(payload: string): string | null {
  try {
    const [ivB64, tagB64, dataB64] = payload.split('.');
    if (!ivB64 || !tagB64 || !dataB64) return null;
    const key = deriveAesKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(ivB64, 'base64')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export async function resolveGeminiConfig(): Promise<{
  apiKey: string | null;
  source: 'env' | 'db' | 'none';
  model: string;
}> {
  const envModel = process.env.GEMINI_MODEL?.trim();
  const dbModelSetting = await prisma.appSetting.findUnique({ where: { key: 'gemini_model' } });
  const model = envModel || dbModelSetting?.value?.trim() || DEFAULT_GEMINI_MODEL;

  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey) {
    return { apiKey: envKey, source: 'env', model };
  }

  const record = await prisma.appSetting.findUnique({ where: { key: DB_KEY_NAME } });
  if (record?.value) {
    const decrypted = decryptSecretValue(record.value);
    if (decrypted) {
      return { apiKey: decrypted, source: 'db', model };
    }
  }

  return { apiKey: null, source: 'none', model };
}

export async function resolveGeminiApiKey(): Promise<{
  apiKey: string | null;
  source: 'env' | 'db' | 'none';
}> {
  const cfg = await resolveGeminiConfig();
  return { apiKey: cfg.apiKey, source: cfg.source };
}

export async function saveEncryptedGeminiApiKey(rawKey: string | null): Promise<void> {
  const trimmed = (rawKey || '').trim();
  if (!trimmed) {
    await prisma.appSetting.deleteMany({ where: { key: DB_KEY_NAME } });
    return;
  }

  const encrypted = encryptSecretValue(trimmed);
  await prisma.appSetting.upsert({
    where: { key: DB_KEY_NAME },
    create: { key: DB_KEY_NAME, value: encrypted },
    update: { value: encrypted, updated_at: new Date() },
  });
}
