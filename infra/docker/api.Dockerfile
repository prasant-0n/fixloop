# syntax=docker/dockerfile:1.7
FROM node:24-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && apk add --no-cache curl
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json turbo.json ./
COPY packages/config/package.json packages/config/
COPY packages/contracts/package.json packages/contracts/
COPY packages/logger/package.json packages/logger/
COPY packages/shared-kernel/package.json packages/shared-kernel/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @fixloop/api...

FROM deps AS build
COPY packages/config packages/config
COPY packages/contracts packages/contracts
COPY packages/logger packages/logger
COPY packages/shared-kernel packages/shared-kernel
COPY apps/api apps/api
COPY docs/api/openapi.yaml docs/api/openapi.yaml
RUN pnpm --filter @fixloop/api... build
RUN pnpm --filter @fixloop/api --prod deploy /prod/api

FROM node:24-alpine AS runner
RUN apk add --no-cache curl
WORKDIR /prod/api
ENV NODE_ENV=production
RUN mkdir -p /var/fixloop/uploads && chown -R node:node /prod/api /var/fixloop
COPY --from=build --chown=node:node /prod/api ./
COPY --from=build --chown=node:node /app/apps/api/dist ./dist
COPY --from=build --chown=node:node /app/apps/api/drizzle ./drizzle
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:4000/api/v1/health/live || exit 1
CMD ["node", "dist/server.js"]
