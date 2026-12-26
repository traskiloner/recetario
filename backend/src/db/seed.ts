import type { PrismaClient } from '@prisma/client';
import { logger } from '../logger';

export const DEFAULT_CATEGORIES = [
  // Métodos de preparación
  {
    name: 'Hecho a mano',
    slug: 'hecho-a-mano',
    kind: 'method' as const,
    icon: 'hand',
    description: 'Cocina tradicional en fogones, cazuela o sartén',
    sort_order: 1,
  },
  {
    name: 'Robot de cocina',
    slug: 'robot-de-cocina',
    kind: 'method' as const,
    icon: 'bot',
    description: 'Thermomix, Monsieur Cuisine, Mambo o similar',
    sort_order: 2,
  },
  {
    name: 'Horno',
    slug: 'horno',
    kind: 'method' as const,
    icon: 'flame',
    description: 'Asados, gratinados y horneados',
    sort_order: 3,
  },
  {
    name: 'Freidora de aire',
    slug: 'freidora-de-aire',
    kind: 'method' as const,
    icon: 'wind',
    description: 'Recetas crujientes y rápidas en Airfryer',
    sort_order: 4,
  },
  {
    name: 'Olla exprés / Fuego lento',
    slug: 'olla-expres',
    kind: 'method' as const,
    icon: 'soup',
    description: 'Guisos de cuchara, olla rápida o slow cooker',
    sort_order: 5,
  },
  // Tipos de plato
  {
    name: 'Entrantes y tapas',
    slug: 'entrantes-y-tapas',
    kind: 'course' as const,
    icon: 'salad',
    description: 'Aperitivos, ensaladas y picoteo para compartir',
    sort_order: 10,
  },
  {
    name: 'Platos principales',
    slug: 'platos-principales',
    kind: 'course' as const,
    icon: 'utensils',
    description: 'Arroces, carnes, pescados, pastas y legumbres',
    sort_order: 11,
  },
  {
    name: 'Postres y repostería',
    slug: 'postres-y-reposteria',
    kind: 'course' as const,
    icon: 'cake',
    description: 'Tartas, bizcochos, natillas y dulces caseros',
    sort_order: 12,
  },
  {
    name: 'Masas y panes',
    slug: 'masas-y-panes',
    kind: 'course' as const,
    icon: 'croissant',
    description: 'Panes caseros, pizzas, empanadas y hojaldres',
    sort_order: 13,
  },
  {
    name: 'Salsas y básicos',
    slug: 'salsas-y-basicos',
    kind: 'course' as const,
    icon: 'droplet',
    description: 'Caldos, sofritos, cremas y acompañamientos',
    sort_order: 14,
  },
  {
    name: 'Desayunos y meriendas',
    slug: 'desayunos-y-meriendas',
    kind: 'course' as const,
    icon: 'coffee',
    description: 'Tortitas, batidos, tostadas y bollería',
    sort_order: 15,
  },
];

export async function ensureDefaultCategories(prisma: PrismaClient) {
  const count = await prisma.category.count();
  if (count > 0) return;

  await prisma.category.createMany({
    data: DEFAULT_CATEGORIES,
    skipDuplicates: true,
  });
  logger.info({ count: DEFAULT_CATEGORIES.length }, 'Seeded default culinary categories');
}

export async function ensureDefaultSettings(prisma: PrismaClient) {
  const defaults: Array<[string, string]> = [
    ['allow_public_registration', 'true'],
    ['allow_search_indexing', 'true'],
    ['site_title', 'recetario'],
    ['site_subtitle', 'Cocina casera hecha a mano y con robot de cocina'],
  ];

  for (const [key, value] of defaults) {
    const exists = await prisma.appSetting.findUnique({ where: { key } });
    if (!exists) {
      await prisma.appSetting.create({ data: { key, value } });
    }
  }
}

export async function seedShowcaseRecipes(prisma: PrismaClient, authorId: number) {
  const existingCount = await prisma.recipe.count();
  if (existingCount > 0) return;

  const categories = await prisma.category.findMany();
  const bySlug = new Map(categories.map((c) => [c.slug, c.id]));

  const handId = bySlug.get('hecho-a-mano');
  const robotId = bySlug.get('robot-de-cocina');
  const tapasId = bySlug.get('entrantes-y-tapas');
  const mainId = bySlug.get('platos-principales');

  // 1. Hecho a mano showcase
  await prisma.recipe.create({
    data: {
      slug: 'croquetas-caseras-cremosas-de-jamon-iberico',
      title: 'Croquetas Caseras Cremosas de Jamón Ibérico',
      summary:
        'Bechamel sedosa trabajada a fuego suave con jamón ibérico picado a cuchillo y un rebozado extracrujiente.',
      servings: 4,
      servings_unit: 'personas (unas 24 unidades)',
      prep_minutes: 30,
      cook_minutes: 35,
      total_minutes: 65,
      difficulty: 'medium',
      status: 'published',
      is_featured: true,
      dietary_tags: ['congelable'],
      tips:
        '• Deja atemperar la leche o infusiónala antes durante 10 minutos con un hueso de jamón para multiplicar el sabor.\n• Deja reposar la masa tapada con film a piel en la nevera de un día para otro: bolearlas será mucho más fácil.\n• Fríe en tandas pequeñas a 180 °C para que no baje la temperatura del aceite y no se abran.',
      source_name: 'Recetario tradicional de casa',
      source_url: null,
      author_id: authorId,
      categories: {
        create: [handId, tapasId]
          .filter((id): id is number => Boolean(id))
          .map((category_id) => ({ category_id })),
      },
      ingredients: {
        create: [
          { group_name: 'Para la bechamel', quantity: 90, unit: 'g', name: 'Mantequilla sin sal', notes: null, sort_order: 0 },
          { group_name: 'Para la bechamel', quantity: 90, unit: 'g', name: 'Harina de trigo común', notes: 'tamizada', sort_order: 1 },
          { group_name: 'Para la bechamel', quantity: 900, unit: 'ml', name: 'Leche entera', notes: 'templada', sort_order: 2 },
          { group_name: 'Para la bechamel', quantity: 180, unit: 'g', name: 'Jamón ibérico', notes: 'picado muy fino', sort_order: 3 },
          { group_name: 'Para la bechamel', quantity: null, unit: null, name: 'Nuez moscada recién rallada y pimienta negra', notes: 'al gusto', sort_order: 4 },
          { group_name: 'Para el rebozado y fritura', quantity: 2, unit: 'unidades', name: 'Huevos camperos L', notes: 'batidos', sort_order: 5 },
          { group_name: 'Para el rebozado y fritura', quantity: 150, unit: 'g', name: 'Pan rallado grueso o panko', notes: null, sort_order: 6 },
          { group_name: 'Para el rebozado y fritura', quantity: 400, unit: 'ml', name: 'Aceite de oliva suave para freír', notes: null, sort_order: 7 },
        ],
      },
      steps: {
        create: [
          {
            step_number: 1,
            title: 'Tostar el roux con el jamón',
            instruction:
              'Funde la mantequilla en una sartén amplia o cazuela baja a fuego medio. Añade el jamón picado apenas 1 minuto para que suelte su grasa aromática, incorpora la harina de golpe y remueve sin parar hasta que pierda el sabor a crudo y tome un tono dorado suave.',
            timer_minutes: 4,
          },
          {
            step_number: 2,
            title: 'Trabajar la bechamel poco a poco',
            instruction:
              'Vierte la leche templada en 4 o 5 tandas sin dejar de remover con varillas o cuchara de madera. Cocina a fuego medio-bajo hasta que la bechamel espese y se despegue limpiamente de las paredes al pasar la espátula. Ajusta de nuez moscada, pimienta y sal (cuidado, el jamón ya aporta sal).',
            timer_minutes: 20,
          },
          {
            step_number: 3,
            title: 'Reposo en frío',
            instruction:
              'Pasa la masa a una fuente amplia, cúbrela con film transparente tocando la superficie para que no haga costra y refrigera al menos 6 horas (ideal toda la noche).',
            timer_minutes: null,
          },
          {
            step_number: 4,
            title: 'Formado y fritura dorada',
            instruction:
              'Da forma a las croquetas con dos cucharas o con manga pastelera, pásalas por huevo batido y después por pan rallado. Fríelas en abundante aceite caliente (180 °C) hasta que estén uniformemente doradas y escúrrelas sobre papel absorbente.',
            timer_minutes: 3,
          },
        ],
      },
    },
  });

  // 2. Robot de cocina showcase
  await prisma.recipe.create({
    data: {
      slug: 'risotto-cremoso-de-setas-y-parmesano-en-robot',
      title: 'Risotto Cremoso de Setas y Parmesano',
      summary:
        'Arroz meloso en su punto exacto preparado sin esfuerzo en robot de cocina con boletus, vino blanco y mantecado final.',
      servings: 4,
      servings_unit: 'personas',
      prep_minutes: 10,
      cook_minutes: 23,
      total_minutes: 33,
      difficulty: 'easy',
      status: 'published',
      is_featured: true,
      dietary_tags: ['vegetariano', 'sin-gluten'],
      tips:
        '• Usa siempre arroz variedad Carnaroli o Arborio: liberan el almidón necesario sin pasarse.\n• El secreto del mantecado es añadir la mantequilla muy fría y el parmesano con el motor ya apagado, removiendo con la espátula y dejando reposar 2 minutos antes de emplatar.',
      source_name: 'Adaptación propia para robot de cocina',
      source_url: 'https://recetario.traskiloner.com',
      author_id: authorId,
      categories: {
        create: [robotId, mainId]
          .filter((id): id is number => Boolean(id))
          .map((category_id) => ({ category_id })),
      },
      ingredients: {
        create: [
          { group_name: null, quantity: 50, unit: 'g', name: 'Queso Parmigiano Reggiano en trozos', notes: 'para rallar al inicio', sort_order: 0 },
          { group_name: null, quantity: 120, unit: 'g', name: 'Chalota o cebolla dulce', notes: 'en cuartos', sort_order: 1 },
          { group_name: null, quantity: 1, unit: 'diente', name: 'Ajo', notes: null, sort_order: 2 },
          { group_name: null, quantity: 35, unit: 'g', name: 'Aceite de oliva virgen extra', notes: null, sort_order: 3 },
          { group_name: null, quantity: 250, unit: 'g', name: 'Setas variadas o boletus frescos', notes: 'laminadas', sort_order: 4 },
          { group_name: null, quantity: 320, unit: 'g', name: 'Arroz Carnaroli o Arborio', notes: null, sort_order: 5 },
          { group_name: null, quantity: 70, unit: 'ml', name: 'Vino blanco seco', notes: null, sort_order: 6 },
          { group_name: null, quantity: 780, unit: 'ml', name: 'Caldo de verduras o ave caliente', notes: null, sort_order: 7 },
          { group_name: null, quantity: 30, unit: 'g', name: 'Mantequilla muy fría en dados', notes: 'para mantecar', sort_order: 8 },
        ],
      },
      steps: {
        create: [
          {
            step_number: 1,
            title: 'Rallar el parmesano',
            instruction:
              'Introduce el parmesano en el vaso limpio y seco, rállalo y resérvalo en un bol.',
            timer_minutes: 1,
            robot_temp: null,
            robot_speed: '10 seg · Vel. 10',
          },
          {
            step_number: 2,
            title: 'Picar y sofreír la base aromática',
            instruction:
              'Pon la chalota, el ajo y el aceite de oliva. Trocea 3 segundos a velocidad 5, baja los restos con la espátula, añade las setas laminadas y sofríe sin cubilete.',
            timer_minutes: 5,
            robot_temp: '120 °C',
            robot_speed: 'Giro inverso · Vel. cuchara',
          },
          {
            step_number: 3,
            title: 'Nacarar el arroz y evaporar el vino',
            instruction:
              'Incorpora el arroz y el vino blanco. Programa sin cubilete para que el alcohol evapore por completo y el grano se selle.',
            timer_minutes: 3,
            robot_temp: '100 °C',
            robot_speed: 'Giro inverso · Vel. 1',
          },
          {
            step_number: 4,
            title: 'Cocción melosa y mantecado final',
            instruction:
              'Añade el caldo caliente y salpimienta. Coloca el cestillo sobre la tapa en lugar del cubilete para evitar salpicaduras. Al terminar, vierte en una fuente, mezcla con la mantequilla fría y el parmesano reservado y sirve de inmediato.',
            timer_minutes: 14,
            robot_temp: '100 °C',
            robot_speed: 'Giro inverso · Vel. cuchara',
          },
        ],
      },
    },
  });
}
