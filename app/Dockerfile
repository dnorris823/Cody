# Cody's app. Node 24 runs the server's TypeScript directly (D14), so the
# image needs the built frontend and the source, and no compile step.

FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM restic/restic:0.17.3 AS restic

FROM node:24-slim
# restic for the nightly encrypted backup (D16).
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

# The node image ships a non-root user with uid 1000.
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data

HEALTHCHECK --interval=1m --timeout=5s \
  CMD node -e "fetch('http://127.0.0.1:8787/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/main.ts"]
