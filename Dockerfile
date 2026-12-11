FROM node:22.16.0-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install --global pnpm@10.33.2
WORKDIR /hq

FROM base AS browser
RUN apt-get update && apt-get install -y --no-install-recommends chromium && rm -rf /var/lib/apt/lists/*

FROM base AS app
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch --frozen-lockfile
COPY . .
RUN pnpm install --offline --frozen-lockfile && pnpm db:generate && pnpm build
USER node
CMD ["pnpm","exec","tsx","apps/api/src/index.ts"]

FROM nginxinc/nginx-unprivileged:1.28-alpine@sha256:7377697a821c131a924a7105fafbe7414db4e9fcc77a6f08f776f33f141ec3f8 AS web
COPY infrastructure/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=app /hq/apps/web/dist /usr/share/nginx/html

FROM browser AS checks
COPY --from=app /hq /hq
ENV CHROMIUM_PATH=/usr/bin/chromium
USER node
