# syntax=docker/dockerfile:1
# The og service image. Build from the repo root so npm workspaces resolve:
#   docker build -f services/og/Dockerfile -t og .
# Stage 1 installs the workspace with npm ci and bundles the service with
# esbuild into dist/server.js (@8bit/shared and the apps/web pixel modules are
# inlined), dist/fonts (the @fontsource WOFFs) and dist/package.json (the two
# external packages, pinned). Stage 2 installs only those two (firebase-admin
# and the native @resvg/resvg-js) and runs as a non-root user.

FROM node:22-slim AS build
WORKDIR /repo
ENV npm_config_fund=false npm_config_audit=false npm_config_update_notifier=false
COPY . .
RUN npm ci --ignore-scripts
RUN npm run bundle -w services/og

FROM node:22-slim
ENV NODE_ENV=production PORT=8080 npm_config_fund=false npm_config_audit=false npm_config_update_notifier=false
WORKDIR /app
COPY --from=build --chown=node:node /repo/services/og/dist/ ./
RUN npm install --omit=dev --ignore-scripts && npm cache clean --force
USER node
EXPOSE 8080
CMD ["node", "--enable-source-maps", "server.js"]
