# Recetario — Cocina a Mano & Robot (`recetario.traskiloner.com`)

Recetario gastronómico online diseñado para funcionar con máxima fluidez en **Raspberry Pi 5 (ARM64)** orquestado mediante **Portainer**, siguiendo la misma arquitectura monorepo probada en [`traskiloner/autotrack`](https://github.com/traskiloner/autotrack).

---

## 1. Características Principales

- **Catálogo Público Rápido (PC y Móvil + PWA)**: Exploración libre sin login, buscador instantáneo (por título, ingrediente, truco o fuente) y combinación de filtros por **Método de elaboración** (*Hecho a mano*, *Robot de cocina*, *Horno*, *Freidora de aire*, *Olla exprés*...) y **Tipo de plato** (*Entrantes*, *Principales*, *Postres*, *Masas*...).
- **Calculadora Interactiva de Raciones**: Indica para cuántas personas aproximadas da cada receta y permite a cualquier visitante subir o bajar comensales recalculando las cantidades automáticamente.
- **Tiempos y Parámetros para Robot de Cocina**: Tiempos desglosados de preparación, cocción/reposo y total, además de etiquetas opcionales de temperatura (`120 °C`, `Varoma`) y velocidad (`Giro inverso · Vel. cuchara`) en cada paso.
- **Sección de "Trucos" y Cita de "Fuente"**: Bloque destacado para trucos de chef y tarjeta de atribución de fuente con enlace externo opcional (detectando YouTube, Instagram, TikTok o web).
- **Modo Cocina Manos Libres (Móvil)**: Mantiene la pantalla encendida mediante `Screen Wake Lock API`, amplía la tipografía de los pasos, permite tachar ingredientes/pasos e incluye un **temporizador flotante con aviso sonoro**.
- **Optimización Automática de Fotos a WebP**: Las fotos subidas desde móvil o PC se reorientan y comprimen automáticamente a WebP + miniatura con `sharp`, ahorrando disco y ancho de banda en la Raspberry Pi 5.
- **Login de Autores y Portal de Administrador**: Asistente de primer arranque para crear el superusuario inicial, creación de usuarios, interruptor para abrir/cerrar registro público y gestión completa de categorías.
- **Previsualización enriquecida (OpenGraph)**: Al compartir un enlace de `recetario.traskiloner.com/receta/...` en WhatsApp o Telegram se muestra el título, foto, tiempos y raciones.

---

## 2. Estructura del Monorepo

```text
recetario/
├── package.json                  # Workspaces de npm (shared, backend, frontend)
├── docker-compose.yml            # Construcción y despliegue local completo
├── docker-compose-portainer.yml  # Stack listo para Portainer (Raspberry Pi 5)
├── Jenkinsfile                   # Pipeline CI/CD hacia Docker Hub
├── shared/                       # Esquemas Zod, tipos TypeScript y escalador de raciones
├── backend/                      # API Express + Prisma + PostgreSQL + Sharp (WebP)
└── frontend/                     # SPA React 19 + Vite + Tailwind CSS v4 + Nginx Gateway
```

---

## 3. Despliegue en Raspberry Pi 5 con Portainer

1. Publica las imágenes en Docker Hub (`traskiloner/recetario-backend:latest` y `traskiloner/recetario-frontend:latest`) mediante el `Jenkinsfile` (o ejecutando `docker compose build` en la propia RPi 5 / `docker buildx build --platform linux/arm64,linux/amd64`).
2. En **Portainer -> Stacks -> Add stack**, pega el contenido de `docker-compose-portainer.yml`.
3. Define las variables de entorno en Portainer:
   - `DB_USER=postgres`
   - `DB_PASSWORD=<tu_password_segura>`
   - `DB_NAME=recetario`
   - `HOST_PORT=4081` *(usa `4081` para convivir con `autotrack` en `4080`)*
   - `SITE_URL=https://recetario.traskiloner.com`
4. Apunta tu proxy inverso (Nginx Proxy Manager / Cloudflare Tunnel / Caddy) del dominio **`recetario.traskiloner.com`** hacia `http://<IP_RASPBERRY_PI>:4081`.
5. Al entrar por primera vez a `https://recetario.traskiloner.com`, aparecerá automáticamente el asistente para crear tu cuenta de **Administrador** (con opción de cargar 2 recetas de muestra).

---

## 4. Desarrollo Local

```bash
# 1. Levantar PostgreSQL en Docker
docker compose up -d db

# 2. Instalar dependencias y compilar tipos compartidos
npm install
npm run build:shared

# 3. Generar cliente Prisma y arrancar backend + frontend
npx prisma generate --schema=backend/prisma/schema.prisma
npm run dev:backend
# En otra terminal:
npm run dev:frontend
```

La web estará disponible en `http://localhost:5173` conectada a la API en `http://localhost:5001`.
