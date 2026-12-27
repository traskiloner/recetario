import { describe, expect, it, vi, beforeEach } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import bcrypt from 'bcryptjs';

const mockPrisma = vi.hoisted(() => ({
  user: {
    count: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
    findMany: vi.fn(),
  },
  appSetting: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    upsert: vi.fn(),
  },
  category: {
    count: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    createMany: vi.fn(),
  },
  recipe: {
    count: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  recipeStep: {
    count: vi.fn(),
  },
  refreshToken: {
    create: vi.fn(),
    findUnique: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
  },
}));

vi.mock('../db', () => ({
  default: mockPrisma,
  prisma: mockPrisma,
  pool: null,
  initDb: vi.fn(),
}));

import { createApp } from '../app';
import { issueTokensForUser } from '../controllers/authController';
import { parseIngredientLine, parseIsoDurationToMinutes } from '../lib/recipeImporter';
import { isSocialVideoUrl } from '../lib/videoRecipeAnalyzer';
import { decryptSecretValue, encryptSecretValue } from '../lib/aiSecret';

describe('Recetario Backend API & Security v2', () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.auditLog.create.mockResolvedValue({ id: 1 });
    mockPrisma.appSetting.findUnique.mockResolvedValue(null);
  });

  it('GET /health returns ok status for Docker/Portainer healthchecks', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', service: 'recetario-backend' });
  });

  it('GET /api/system/status reports needsAdminSetup and SEO indexing status', async () => {
    mockPrisma.user.count.mockResolvedValueOnce(0);
    mockPrisma.appSetting.findMany.mockResolvedValueOnce([
      { key: 'allow_public_registration', value: 'true' },
      { key: 'allow_search_indexing', value: 'true' },
      { key: 'site_title', value: 'recetario' },
    ]);
    mockPrisma.appSetting.findUnique.mockResolvedValueOnce(null);

    const res = await request(app).get('/api/system/status');
    expect(res.status).toBe(200);
    expect(res.body.needsAdminSetup).toBe(true);
    expect(res.body.allowPublicRegistration).toBe(true);
    expect(res.body.allowSearchIndexing).toBe(true);
    expect(res.body.aiVideoEnabled).toBe(false);
  });

  it('GET /api/recipes lists published recipes with dietaryTags for public visitors', async () => {
    mockPrisma.recipe.count.mockResolvedValueOnce(1);
    mockPrisma.recipe.findMany.mockResolvedValueOnce([
      {
        id: 1,
        slug: 'tortilla-de-patatas',
        title: 'Tortilla de Patatas Jugosa',
        summary: 'Clásica tortilla española',
        cover_image_url: null,
        thumbnail_url: null,
        servings: 4,
        servings_unit: 'personas',
        prep_minutes: 15,
        cook_minutes: 20,
        total_minutes: 35,
        difficulty: 'easy',
        status: 'published',
        is_featured: true,
        dietary_tags: ['sin-gluten', 'vegetariano'],
        tips: 'Usa patata monalisa',
        source_name: 'Abuela',
        source_url: null,
        created_at: new Date(),
        updated_at: new Date(),
        author: { id: 1, username: 'admin', display_name: 'Alberto' },
        categories: [
          {
            category: {
              id: 1,
              name: 'Hecho a mano',
              slug: 'hecho-a-mano',
              kind: 'method',
              icon: 'hand',
              description: null,
              sort_order: 1,
            },
          },
        ],
      },
    ]);

    const res = await request(app).get('/api/recipes?maxMinutes=45&tag=sin-gluten');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].dietaryTags).toEqual(['sin-gluten', 'vegetariano']);
  });

  it('POST /api/recipes rejects unauthenticated callers and allows authenticated authors', async () => {
    const unauth = await request(app).post('/api/recipes').send({ title: 'Test' });
    expect(unauth.status).toBe(401);

    mockPrisma.refreshToken.create.mockResolvedValueOnce({ id: 1 });
    const { accessToken } = await issueTokensForUser({
      id: 10,
      role: 'author',
      token_version: 0,
    });

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 10,
      username: 'chef',
      display_name: 'Chef',
      email: 'chef@traskiloner.com',
      role: 'author',
      is_active: true,
      is_approved: true,
      token_version: 0,
    });
    mockPrisma.recipe.findUnique.mockResolvedValueOnce(null);
    mockPrisma.recipe.create.mockResolvedValueOnce({
      id: 42,
      slug: 'gazpacho-andaluz-en-robot',
      title: 'Gazpacho Andaluz en Robot',
      summary: 'Fresco y emulsionado',
      cover_image_url: null,
      thumbnail_url: null,
      servings: 6,
      servings_unit: 'vasos',
      prep_minutes: 10,
      cook_minutes: 5,
      total_minutes: 15,
      difficulty: 'easy',
      status: 'published',
      is_featured: false,
      dietary_tags: ['vegano'],
      tips: 'Sirve muy frío',
      source_name: 'Receta familiar',
      source_url: 'https://recetario.traskiloner.com',
      created_at: new Date(),
      updated_at: new Date(),
      author: { id: 10, username: 'chef', display_name: 'Chef' },
      categories: [],
      ingredients: [
        {
          id: 1,
          group_name: null,
          quantity: 1000,
          unit: 'g',
          name: 'Tomate pera maduro',
          notes: null,
          sort_order: 0,
        },
      ],
      steps: [
        {
          id: 1,
          step_number: 1,
          title: 'Triturar',
          instruction: 'Tritura todo hasta emulsionar con el AOVE.',
          timer_minutes: 3,
          robot_temp: null,
          robot_speed: 'Vel. 10',
          image_url: '/uploads/step1.webp',
        },
      ],
    });

    const created = await request(app)
      .post('/api/recipes')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Gazpacho Andaluz en Robot',
        summary: 'Fresco y emulsionado',
        servings: 6,
        servingsUnit: 'vasos',
        prepMinutes: 10,
        cookMinutes: 5,
        difficulty: 'easy',
        status: 'published',
        dietaryTags: ['vegano'],
        tips: 'Sirve muy frío',
        sourceName: 'Receta familiar',
        sourceUrl: 'https://recetario.traskiloner.com',
        categoryIds: [2],
        ingredients: [{ quantity: 1000, unit: 'g', name: 'Tomate pera maduro', sortOrder: 0 }],
        steps: [
          {
            stepNumber: 1,
            title: 'Triturar',
            instruction: 'Tritura todo hasta emulsionar con el AOVE.',
            timerMinutes: 3,
            robotSpeed: 'Vel. 10',
            imageUrl: '/uploads/step1.webp',
          },
        ],
      });

    expect(created.status).toBe(201);
    expect(created.body.steps[0].imageUrl).toBe('/uploads/step1.webp');
  });

  it('POST /api/auth/register blocks spam honeypot bots and creates unapproved accounts for humans', async () => {
    const botRes = await request(app).post('/api/auth/register').send({
      username: 'spambot',
      displayName: 'Spam Bot',
      email: 'bot@spam.com',
      password: 'password1234',
      website: 'https://spam-link.example',
    });
    expect(botRes.status).toBe(400);

    mockPrisma.appSetting.findUnique.mockResolvedValueOnce({
      key: 'allow_public_registration',
      value: 'true',
    });
    mockPrisma.user.count.mockResolvedValueOnce(1); // pending count < 25
    mockPrisma.user.findFirst.mockResolvedValueOnce(null);
    mockPrisma.user.create.mockImplementationOnce(async ({ data }: any) => ({
      id: 99,
      ...data,
      created_at: new Date(),
    }));

    const regRes = await request(app).post('/api/auth/register').send({
      username: 'nuevoautor',
      displayName: 'Nuevo Autor',
      email: 'nuevo@traskiloner.com',
      password: 'password1234',
      website: '',
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.pendingApproval).toBe(true);
    expect(regRes.body.accessToken).toBeUndefined();
  });

  it('POST /api/auth/login sets HttpOnly refresh cookie and enforces 5-attempt account lockout', async () => {
    const hash = await bcrypt.hash('CorrectPassword123', 4);

    // 5th failed attempt triggers lockout (429)
    mockPrisma.user.findFirst.mockResolvedValueOnce({
      id: 1,
      username: 'admin',
      display_name: 'Alberto',
      email: 'admin@traskiloner.com',
      password_hash: hash,
      role: 'admin',
      is_active: true,
      is_approved: true,
      failed_login_attempts: 4,
      locked_until: null,
      token_version: 0,
      created_at: new Date(),
    });
    mockPrisma.user.update.mockResolvedValueOnce({});

    const lockedRes = await request(app).post('/api/auth/login').send({
      identifier: 'admin',
      password: 'WrongPassword',
    });
    expect(lockedRes.status).toBe(429);

    // Valid login issues HttpOnly; SameSite=Strict cookie
    const unlockedUser = {
      id: 1,
      username: 'admin',
      display_name: 'Alberto',
      email: 'admin@traskiloner.com',
      password_hash: hash,
      role: 'admin',
      is_active: true,
      is_approved: true,
      failed_login_attempts: 0,
      locked_until: null,
      token_version: 0,
      created_at: new Date(),
    };
    mockPrisma.user.findFirst.mockResolvedValueOnce(unlockedUser);
    mockPrisma.user.update.mockResolvedValueOnce(unlockedUser);
    mockPrisma.refreshToken.create.mockResolvedValueOnce({ id: 1 });

    const okRes = await request(app).post('/api/auth/login').send({
      identifier: 'admin',
      password: 'CorrectPassword123',
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.accessToken).toBeDefined();
    expect(okRes.body.refreshToken).toBeUndefined(); // Never exposed in JSON body
    const setCookie = okRes.headers['set-cookie']?.[0] || '';
    expect(setCookie).toContain('recetario_rt=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
  });

  it('GET /robots.txt and /sitemap.xml respect SEO indexing setting', async () => {
    mockPrisma.appSetting.findUnique.mockResolvedValueOnce({
      key: 'allow_search_indexing',
      value: 'false',
    });
    const blockedRobots = await request(app).get('/robots.txt');
    expect(blockedRobots.status).toBe(200);
    expect(blockedRobots.text).toContain('Disallow: /');
    expect(blockedRobots.text).toContain('GPTBot');

    mockPrisma.appSetting.findUnique.mockResolvedValueOnce({
      key: 'allow_search_indexing',
      value: 'true',
    });
    mockPrisma.recipe.findMany.mockResolvedValueOnce([
      { slug: 'paella', updated_at: new Date('2026-12-26T10:00:00Z') },
    ]);
    const sitemap = await request(app).get('/sitemap.xml');
    expect(sitemap.status).toBe(200);
    expect(sitemap.text).toContain('/receta/paella');
  });

  it('recipeImporter parses ISO-8601 durations and Spanish ingredient lines cleanly', () => {
    expect(parseIsoDurationToMinutes('PT1H25M')).toBe(85);
    expect(parseIsoDurationToMinutes('PT30M')).toBe(30);

    const parsed = parseIngredientLine('250 gr de harina de fuerza', 0);
    expect(parsed.quantity).toBe(250);
    expect(parsed.unit).toBe('g');
    expect(parsed.name).toBe('harina de fuerza');
  });

  it('GET /api/admin/backup/export streams a valid ZIP archive for administrators', async () => {
    mockPrisma.refreshToken.create.mockResolvedValueOnce({ id: 1 });
    const { accessToken } = await issueTokensForUser({
      id: 1,
      role: 'admin',
      token_version: 0,
    });
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 1,
      username: 'admin',
      display_name: 'Alberto',
      email: 'admin@traskiloner.com',
      role: 'admin',
      is_active: true,
      is_approved: true,
      token_version: 0,
    });
    mockPrisma.category.findMany.mockResolvedValueOnce([]);
    mockPrisma.recipe.findMany.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/api/admin/backup/export')
      .set('Authorization', `Bearer ${accessToken}`)
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/zip');
    expect((res.body as Buffer).subarray(0, 2).toString('ascii')).toBe('PK');
  });

  it('isSocialVideoUrl and AES-256-GCM Gemini secret storage validate and encrypt cleanly', () => {
    expect(isSocialVideoUrl('https://www.instagram.com/reel/C9xyz/')).toBe(true);
    expect(isSocialVideoUrl('https://vm.tiktok.com/ZMxyz/')).toBe(true);
    expect(isSocialVideoUrl('https://www.youtube.com/shorts/abc123')).toBe(true);
    expect(isSocialVideoUrl('https://evil-instagram.com/reel/123')).toBe(false);
    expect(isSocialVideoUrl('https://directoalpaladar.com/receta')).toBe(false);

    const cipher = encryptSecretValue('AIzaSyDummyFreeTierKey12345');
    expect(cipher).not.toContain('AIzaSy');
    expect(decryptSecretValue(cipher)).toBe('AIzaSyDummyFreeTierKey12345');
    expect(decryptSecretValue('tampered.payload.value')).toBeNull();
  });

  it('sharp converts uploaded raster buffer to WebP cleanly', async () => {
    const pngBuffer = await sharp({
      create: {
        width: 80,
        height: 60,
        channels: 3,
        background: { r: 54, g: 91, b: 69 },
      },
    })
      .png()
      .toBuffer();

    const webpBuffer = await sharp(pngBuffer).webp({ quality: 80 }).toBuffer();
    const meta = await sharp(webpBuffer).metadata();
    expect(meta.format).toBe('webp');
  });
});
