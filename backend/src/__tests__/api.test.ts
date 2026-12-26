import { describe, expect, it, vi, beforeEach } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';

// Mock Prisma DB layer so unit/API tests run deterministically inside Docker build without Postgres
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
  initDb: vi.fn(),
}));

import { createApp } from '../app';
import { issueTokensForUser } from '../controllers/authController';

describe('Recetario Backend API', () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /health returns ok status for Docker/Portainer healthchecks', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', service: 'recetario-backend' });
  });

  it('GET /api/system/status reports needsAdminSetup when no admin exists', async () => {
    mockPrisma.user.count.mockResolvedValueOnce(0);
    mockPrisma.appSetting.findMany.mockResolvedValueOnce([
      { key: 'allow_public_registration', value: 'true' },
      { key: 'site_title', value: 'recetario' },
    ]);

    const res = await request(app).get('/api/system/status');
    expect(res.status).toBe(200);
    expect(res.body.needsAdminSetup).toBe(true);
    expect(res.body.allowPublicRegistration).toBe(true);
  });

  it('GET /api/recipes lists published recipes for unauthenticated public visitors', async () => {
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

    const res = await request(app).get('/api/recipes');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].title).toBe('Tortilla de Patatas Jugosa');
    expect(res.body.items[0].hasTips).toBe(true);
    expect(res.body.items[0].categories[0].name).toBe('Hecho a mano');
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
          image_url: null,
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
          },
        ],
      });

    expect(created.status).toBe(201);
    expect(created.body.slug).toBe('gazpacho-andaluz-en-robot');
    expect(created.body.steps[0].robotSpeed).toBe('Vel. 10');
  });

  it('POST /api/auth/register creates pending user requiring admin approval before login', async () => {
    mockPrisma.appSetting.findUnique.mockResolvedValueOnce({
      key: 'allow_public_registration',
      value: 'true',
    });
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
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.pendingApproval).toBe(true);
    expect(regRes.body.accessToken).toBeUndefined();
    expect(mockPrisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ is_approved: false }),
      })
    );
  });

  it('sharp converts uploaded raster buffer to WebP cleanly', async () => {
    const pngBuffer = await sharp({
      create: {
        width: 80,
        height: 60,
        channels: 3,
        background: { r: 217, g: 93, b: 57 },
      },
    })
      .png()
      .toBuffer();

    const webpBuffer = await sharp(pngBuffer).webp({ quality: 80 }).toBuffer();
    const meta = await sharp(webpBuffer).metadata();
    expect(meta.format).toBe('webp');
  });
});
