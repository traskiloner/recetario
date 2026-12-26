#!/bin/sh
set -e

# Ensure persistent Docker volume directory is writable by unprivileged 'node' user
mkdir -p /app/backend/uploads
if [ "$(id -u)" = "0" ]; then
  chown -R node:node /app/backend/uploads
  exec su-exec node "$@"
fi

exec "$@"
