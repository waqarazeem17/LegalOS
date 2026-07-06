# AI LegalOS

The operating system for law firms — case management, hearings & deadlines,
documents, AI assistance, billing, and client portal. Built for the Pakistani
legal market. Deployed as a fully isolated stack per firm.

## Stack

- **Web:** Next.js (App Router) + TypeScript + Tailwind CSS
- **DB:** PostgreSQL + Prisma (one database per firm)
- **Jobs:** BullMQ + Redis worker (reminders, AI processing, messaging)
- **Storage:** S3-compatible (MinIO)
- **AI:** Claude API (summaries, drafting) — behind `packages/ai`

## Repository layout

```
apps/
  web/        # Next.js app (UI + server actions + auth)
  worker/     # BullMQ worker (hearing/deadline reminders, messaging)
packages/
  db/         # Prisma schema, client, migrations, seed
deploy/
  docker-compose.yml   # dev infrastructure (postgres, redis, minio)
```

## Getting started (development)

```bash
pnpm install
docker compose -f deploy/docker-compose.yml up -d   # postgres + redis + minio
cp .env.example .env                                 # then edit values
pnpm db:migrate                                      # create schema
pnpm db:seed                                         # demo firm data
pnpm dev                                             # web on :3000
```

Demo login (after seeding): `partner@demo.pk` / `demo1234`

## Per-firm deployment

Each firm gets its own isolated stack (web + worker + postgres + redis + minio)
on its own subdomain. See `deploy/` for the production compose template.
Fleet management via Coolify/Dokploy — build images once in CI, bump image tags
per firm to update.
