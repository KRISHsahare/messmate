# MESSMATE — single-container deployment for the SQLite build.
#
# SQLite needs a real filesystem, so this image expects a volume mounted at
# /data (DATABASE_FILE points into it) and exactly one running instance.

FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Demo data is never seeded during a build: ingestion happens at runtime, and
# only when the environment asks for it (see lib/demo.ts).
RUN npm run build

FROM node:24-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    DATABASE_FILE=/data/messmate.db \
    BACKUP_DIR=/data/backups

COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/next.config.ts ./next.config.ts
# The schema is read at runtime, so it has to be in the image.
COPY --from=build /app/lib/schema.sql ./lib/schema.sql
COPY --from=build /app/scripts ./scripts

RUN mkdir -p /data /data/backups

EXPOSE 3000

# The entrypoint restores a backup when RESTORE_ON_BOOT is set, starts the
# backup loop beside the server (BACKUP_SCHEDULE=off disables it) and forwards
# SIGTERM so `docker stop` and platform deploys shut down cleanly.
CMD ["node", "scripts/container-entry.mjs"]
