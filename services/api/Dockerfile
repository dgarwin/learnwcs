# syntax=docker/dockerfile:1
# The api service image. Build from the repo root so npm workspaces resolve:
#   docker build -f services/api/Dockerfile -t api .
# Stage 1 installs the workspace with npm ci and bundles the service with
# esbuild into dist/server.js (@8bit/shared's TypeScript source is inlined)
# and dist/package.json (firebase-admin, pinned, kept external because its gRPC
# stack needs __dirname). Stage 2 installs only that and runs as non-root.

FROM node:22-slim AS build
WORKDIR /repo
ENV npm_config_fund=false npm_config_audit=false npm_config_update_notifier=false
COPY . .
RUN npm ci --ignore-scripts
RUN npm run bundle -w services/api

FROM node:22-slim
ENV NODE_ENV=production PORT=8080 npm_config_fund=false npm_config_audit=false npm_config_update_notifier=false
WORKDIR /app
COPY --from=build --chown=node:node /repo/services/api/dist/ ./
RUN npm install --omit=dev --ignore-scripts && npm cache clean --force
USER node
EXPOSE 8080
CMD ["node", "--enable-source-maps", "server.js"]
