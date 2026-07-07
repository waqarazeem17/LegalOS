# AI LegalOS

The operating system for law firms — case management, hearings & deadlines,
documents, billing, client portal, and team collaboration. Built for the
Pakistani legal market. Deployed as a fully isolated stack per firm.

## Stack

- **Web:** Next.js (App Router) + TypeScript + Tailwind CSS
- **DB:** PostgreSQL + Prisma (one database per firm)
- **Jobs:** BullMQ + Redis worker (reminders, messaging)
- **Storage:** S3-compatible (MinIO)
- **AI:** Claude API (summaries, drafting — upcoming phase)

## Roles & access

Seven roles with strict server-side enforcement (see
`AI_LegalOS_Roles_and_Database_Spec.md`): **Admin** (only role that creates
users — no self-registration), **Partner**, **Lawyer** and **Paralegal**
(assigned cases only), **Receptionist** (clients/appointments/intakes, no
internal notes or documents), **Finance** (billing only), and **Client**
(portal: own cases, shared documents, bills, messages). Users are never
deleted — deactivated instead. Every important action lands in the audit log.

## Repository layout

```
apps/
  web/        # Next.js app (UI + server actions + auth)
  worker/     # BullMQ worker (hearing/deadline reminders, messaging)
packages/
  db/         # Prisma schema, client, migrations, seed
deploy/
  docker-compose.yml       # dev infrastructure (postgres, redis, minio)
  docker-compose.firm.yml  # per-firm production template
```

## Getting started

```bash
pnpm install
docker compose -f deploy/docker-compose.yml up -d   # postgres + redis + minio

# configure the instance
cp .env.example .env        # set ADMIN_EMAIL, ADMIN_PASSWORD, FIRM_NAME, …
                            # (packages/db/.env and apps/web/.env for local dev)

pnpm db:migrate             # create schema
pnpm db:seed                # bootstrap firm settings + the admin account
pnpm dev                    # web on :3000
```

Sign in with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` you configured, then create
your team from the **Users** screen and hand credentials to each member.

## Per-firm deployment

Each firm gets its own isolated stack (web + worker + postgres + redis + minio)
on its own subdomain. See `deploy/docker-compose.firm.yml`. Fleet management
via Coolify/Dokploy — build images once in CI, bump image tags per firm to
update. Set the `ADMIN_*` and `FIRM_*` variables per deployment before running
the seed.
