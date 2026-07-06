# Worker image — reminder scans + (later) AI processing and messaging.
FROM node:22-alpine AS base
RUN corepack enable pnpm
WORKDIR /app

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json turbo.json ./
COPY apps/worker/package.json apps/worker/
COPY packages/db/package.json packages/db/
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm --filter @legalos/db generate

ENV NODE_ENV=production
CMD ["pnpm", "--filter", "@legalos/worker", "start"]
