# recetario. — Traskiloner Kitchen (`recetario.traskiloner.com`)

Recetario gastronómico online diseñado para funcionar con máxima fluidez y seguridad en **Raspberry Pi 5 (ARM64)** orquestado mediante **Portainer**, siguiendo la arquitectura monorepo probada en [`traskiloner/autotrack`](https://github.com/traskiloner/autotrack).

---

## 1. Características Principales

- **Catálogo Público Rápido y Buscador sin Tildes (`unaccent`)**: Exploración sin login, buscador en español insensible a tildes (*"calabacin"* encuentra *"Calabacín"*) y filtros combinables por **Método** (*Hecho a mano*, *Robot de cocina*, *Horno*, *Freidora de aire*, *Olla exprés*), **Tipo de plato**, **Tiempo máximo** (*≤ 15 min*, *≤ 30 min*...) y **Etiquetas rápidas** (*Tupper*, *Congelable*, *Sin gluten*, *Vegetariano*...).
- **Importador Automático desde Web, Instagram Reels, TikTok o Vídeo**:
  - **Webs de cocina**: Extrae instantáneamente metadatos `schema.org/Recipe`.
  - **Vídeos sociales (Instagram, TikTok, YouTube Shorts) o archivo de vídeo del móvil**: Utiliza `yt-dlp` + `ffmpeg` + **Gemini Flash (capa gratuita de Google AI Studio)** para ver los rótulos en pantalla, escuchar la voz del vídeo, leer la descripción, extraer un fotograma WebP de portada y rellenar ingredientes, pasos, tiempos, trucos y fuente automáticamente.
- **Calculadora Interactiva de Raciones y Lista de la Compra (WhatsApp)**: Ajusta comensales recalculando fracciones y cantidades en tiempo real, agrupa ingredientes de varias recetas en la **Lista de la compra** y envíala por WhatsApp en un toque.
- **Modo Cocina Manos Libres + Temporizador + Fotos por Paso**: Bloqueo de apagado de pantalla (`WakeLock`), letra ampliada, checklist táctil, parámetros de robot de cocina (`120 °C`, `Vel. cuchara`), fotos opcionales en cada paso, sección destacada de **Trucos** y **Recetas relacionadas** + botón **Versionar receta**.
- **PWA Offline + Libro PDF Completo**: Service Worker para consultar sin conexión las recetas visitadas recientemente y ruta `/libro` para imprimir o guardar en PDF todo el recetario maquetado con portada e índice.
- **Backup Completo en `.zip` + Backups Diarios Automáticos**: Contenedor `recetario_db_backup` con rotación de 14 días de `pg_dump` comprimido y descarga bajo demanda de `.zip` (JSON + fotografías WebP) desde el panel de Administración.
- **SEO Rico y Control de Rastreadores**: Datos estructurados JSON-LD `schema.org/Recipe`, `sitemap.xml` dinámico, tarjetas OpenGraph para WhatsApp/Telegram e interruptor en Administración para permitir indexación o bloquear buscadores y bots de IA (`GPTBot`, `CCBot`) en `robots.txt`.

---

## 2. Arquitectura de Seguridad

- **Sesiones en Cookie `HttpOnly; Secure; SameSite=Strict`**: El `refreshToken` nunca se expone a `localStorage` ni a JavaScript; el `accessToken` vive exclusivamente en memoria de React.
- **Aprobación obligatoria del Administrador + Anti-Spam**: Las solicitudes de cuenta incluyen campo *Honeypot*, control de tiempo mínimo, límite estricto por IP y tope de cola pendiente.
- **Bloqueo Anti-Fuerza Bruta y Auditoría**: Bloqueo temporal automático de cuenta tras 5 fallos consecutivos y pestaña de **Auditoría** en el panel Admin con registro de IPs reales (`CF-Connecting-IP` / `X-Real-IP`).
- **CSP Estricta y Fuentes Autoalojadas**: Cero peticiones a servidores externos de Google Fonts; cabeceras `Content-Security-Policy` (`script-src 'self'`), `X-Frame-Options: DENY` y `nosniff` en Nginx.
- **Subidas Seguras y Contenedores sin Privilegios**: Límite de 40 MP contra *image bombs* en `sharp`, borrado automático de metadatos GPS/EXIF al codificar a WebP, limpieza automática de fotos huérfanas, ejecución del backend como usuario `node` (`no-new-privileges:true`) y límites de RAM (`mem_limit`) para proteger la Raspberry Pi 5.

---

## 3. Actualización en Portainer (Sin pérdida de datos)

1. Haz `git push` para que Jenkins publique las nuevas imágenes `:latest` en Docker Hub.
2. En **Portainer → Stacks → `recetario` → Editor**:
   - Actualiza el contenido con `docker-compose-portainer.yml` (que añade los límites de memoria, `no-new-privileges` y el contenedor `recetario_db_backup`).
   - Activa **Re-pull image and redeploy** y pulsa **Update the stack**.
3. Al arrancar, `recetario_backend` aplicará automáticamente la migración incremental `20261226230000_v2_features_and_security` conservando todos tus usuarios y recetas existentes.
