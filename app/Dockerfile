# Cody's app. Node 24 runs the server's TypeScript directly (D14), so the
# image needs the built frontend and the source, and no compile step.

FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# The Agent SDK ships its Claude Code binary per platform, and npm installs the
# musl build next to the glibc one. This image is Debian, so it uses glibc.
# Dropping musl saves about 350 MB.
RUN npm run build && npm prune --omit=dev \
 && rm -rf node_modules/@anthropic-ai/claude-agent-sdk-linux-*-musl

# Keep this at or above the restic that created the repository, which was
# 0.20.0 on the PC. An older restic may not read a newer repository.
FROM restic/restic:0.20.0 AS restic

FROM node:24-slim
# restic for the nightly encrypted backup (D16). restic checks TLS against the
# system's certificate store, which the slim image leaves out. Node carries its
# own, so only restic needs this.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY --from=restic /usr/bin/restic /usr/local/bin/restic
ENV NODE_ENV=production \
    CODY_PORT=8787 \
    CODY_DATA_DIR=/data \
    CODY_DB_PATH=/data/cody.db
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/shared ./shared
COPY --from=build /app/scripts ./scripts
# Cody's read_guide tool reads the family guide. The screenshots stay out.
COPY --from=build /app/guide/guide.md ./guide/guide.md

# The node image ships a non-root user with uid 1000.
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data

HEALTHCHECK --interval=1m --timeout=5s \
  CMD node -e "fetch('http://127.0.0.1:8787/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/main.ts"]
