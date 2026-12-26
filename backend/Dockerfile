FROM node:22-alpine

# su-exec drops root privileges to 'node' after fixing volume permissions
RUN apk add --no-cache su-exec

WORKDIR /app

# Copy workspace manifests
COPY package*.json ./
COPY shared/package*.json ./shared/
COPY backend/package*.json ./backend/

# Install dependencies
RUN npm ci --include=dev

# Build shared package
COPY shared/ ./shared/
RUN npm run build -w shared

# Copy backend source & Prisma schema/migrations
COPY backend/ ./backend/

# Generate Prisma Client
RUN npx prisma generate --schema=backend/prisma/schema.prisma

# Build TypeScript backend
RUN npm run build -w backend

# Run unit/API tests during image build
RUN npm test -w backend

RUN mkdir -p /app/backend/uploads && \
    chmod +x /app/backend/docker-entrypoint.sh && \
    chown -R node:node /app

EXPOSE 5001

WORKDIR /app/backend

ENTRYPOINT ["/app/backend/docker-entrypoint.sh"]
CMD ["npm", "run", "start"]
