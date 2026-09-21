# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this
directory.

## Overview

TexLeaf is a free, MIT-licensed Overleaf alternative: a browser LaTeX editor with real-time
multi-user editing, server-side compiles in a sandbox, and a live PDF preview. There is no paid
tier and no feature gate — a single donation link is the only monetisation.

## Structure

```
TexLeaf/
├── CLAUDE.md, AGENTS.md, LICENSE (MIT), README.md
├── docker-compose.yml         # dev Postgres on :5441
├── docker-compose.prod.yml    # Coolify "Docker Compose" resource — web + db
├── restart.sh                 # everyday launcher (--reset|--db|--web|--test)
├── apps/
│   ├── web/                   # Next.js 16, pnpm, flat layout (app/ components/ lib/ tests/ drizzle/)
│   ├── sync/                  # Hocuspocus/Yjs WebSocket server — not yet present (plans 2 and 3)
│   └── compiler/              # TeX Live + bubblewrap HTTP service — not yet present (plans 2 and 3)
└── packages/shared/           # zod schemas, log parser, path validation
```

`AGENTS.md` is a standing warning: this is Next.js 16, not the Next.js in your training data.
Read `apps/web/node_modules/next/dist/docs/` before writing app code.

## Commands

Run from the repo root unless noted.

```bash
pnpm install            # install every workspace package
pnpm --filter web dev   # Next.js dev server on http://localhost:3013
pnpm typecheck          # next typegen + tsc --noEmit across the workspace
pnpm test:unit          # vitest run across the workspace
pnpm test:integration   # Postgres-backed vitest runs (needs Docker)
pnpm lint               # eslint
pnpm build              # production build of apps/web
```

`./restart.sh [--reset|--db|--web|--test]` is the everyday launcher.

## Architecture decisions

| Concern | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript strict, Tailwind v4 |
| Database | PostgreSQL 18 + Drizzle ORM, hand-reviewed SQL migrations |
| Auth | Firebase Auth (Google + Apple SSO), verified server-side with `firebase-admin` |
| Sessions | Own `sessions` table; httpOnly `texleaf_session` cookie, SameSite=Lax, 30 days |
| Route guard | `withUser()` from `lib/auth.ts` wraps a handler — a *thrown* `Response` becomes a 500 in the App Router, so the guard returns the 401 instead of throwing it |
| Real-time | Yjs CRDT over a Hocuspocus WebSocket service (`apps/sync`), one Y.Doc per text file |
| Compile | `apps/compiler` — TeX Live + `latexmk` under bubblewrap, never on the proxy network |
| Storage | Cloudflare R2 for binaries and built PDFs; text lives in Postgres as Yjs docs |
| Hosting | Contabo VPS via Coolify, one compose project, Traefik routing |

## Deployment

Contabo VPS via Coolify, target host `texleaf.versesoftware.org`. Push to `main` auto-deploys
once the Coolify app exists.

**Never deploy to production without explicit approval.** The image and the compose file are in
the repo; the Coolify resource, the DNS record and the first deploy are **not done yet** and wait
on Emre.

### The image

`apps/web/Dockerfile`, built with the **repo root as context** (the workspace lockfile and
`packages/shared` live there), not `apps/web`:

```bash
docker build -f apps/web/Dockerfile -t texleaf-web .
```

- **Single stage on purpose.** `pnpm db:migrate` runs `tsx lib/db/migrate.ts` at container start,
  so the runtime image keeps the dev dependency tree. A slimmer multi-stage image would have to
  move migrations somewhere else first.
- **The build is the CI.** Coolify deploys `main` on every push with nothing in front of it, so
  the gate lives in the image: `pnpm typecheck && pnpm test:unit && pnpm --filter web build`. A red
  typecheck or unit suite fails the build and Coolify keeps the old container serving.
  `pnpm test:integration` needs a live Postgres and must never run in the image — it runs in
  `./restart.sh --test`.
- Listens on **3013**. `HEALTHCHECK` uses `node -e "fetch(...)"` because `node:22-slim` has no
  `curl`. `CMD` uses `exec` so Next is PID 1 and receives Coolify's `SIGTERM` instead of being
  SIGKILLed with requests in flight.

### The Coolify resource

Type **Docker Compose**, repo `emre6943/TexLeaf`, branch `main`, compose file
`docker-compose.prod.yml`, FQDN `https://texleaf.versesoftware.org` on the `web` service,
port 3013. Coolify writes the Traefik labels from that FQDN — none are hand-written in the
compose file. Two services: `web` and `db` (postgres:18-alpine, named volume `texleaf-pg`).

Environment variables to set on the resource:

| Variable | Notes |
|---|---|
| `POSTGRES_PASSWORD` | generate with `openssl rand -base64 32`; the compose file builds `DATABASE_URL` from it |
| `APP_ORIGIN` | **not a Coolify variable** — pinned as a literal in `docker-compose.prod.yml`; a value set in Coolify is ignored, so change it in that file |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | **Build Variable** |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | **Build Variable** |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | **Build Variable** |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | **Build Variable** |
| `NEXT_PUBLIC_APPLE_SIGNIN` | **Build Variable**, optional |
| `NEXT_PUBLIC_DONATE_URL` | **Build Variable**, optional |
| `FIREBASE_SERVICE_ACCOUNT_B64` | runtime only; never committed |

⚠️ **The "Build Variable" trap.** Every `NEXT_PUBLIC_*` value is inlined by `next build`, which
runs *inside the image build*. Coolify passes a variable to the build only when **Build Variable**
is ticked on it. Leave it unticked and the value is an empty string in the browser bundle: the
Google sign-in button silently disappears in production, with no error in any log. Tick it on
every `NEXT_PUBLIC_*` variable.

⚠️ **`APP_ORIGIN` must equal the exact origin the app is served on**, scheme and host included
(`https://texleaf.versesoftware.org`, no trailing slash, not the apex, not `http://`). The
Origin/CSRF check in `lib/auth.ts` compares against it, so a mismatch makes **every mutating route
403** while GETs keep working — which reads as "sign-in is broken" rather than as a config error.

Also needed before the first deploy: an A record for `texleaf.versesoftware.org` in the
`versesoftware.org` zone pointing at the VPS, and `texleaf.versesoftware.org` added to the
Firebase console's authorised domains.

## Environment Variables

See `apps/web/.env.example` (added in Task 2). No `.env` file is ever committed.

## Testing

Tests are vitest, split in two:

- `test:unit` — pure logic (path validation, log parsing, session primitives, Y.Doc round-trips).
  No Docker, no network.
- `test:integration` — Postgres-backed `*.dbtest.ts` files, run against the local dev database.
  `tests/guard.ts` refuses to run them against anything but `localhost:5441` unless `DBTEST=1` is
  set by hand, so the script must NOT set that variable itself.

The Docker image build gates on `typecheck` + `test:unit` only, because integration tests need a
live Postgres and cannot run inside an image build. `./restart.sh --test` runs both locally.

## Status log

- **2026-09-21** — foundation plan started. Repository, pnpm workspace, `apps/web` scaffold and
  `packages/shared` (`isSafeProjectPath`) in place; nothing deployed.
- **2026-09-21** — foundation code complete (auth, DB, Dockerfile); production deploy pending
  approval. The image builds and runs locally against the dev Postgres (`/api/health` →
  `{"status":"ok"}`, `/api/health/ready` → `{"status":"ok","db":"ok"}`); the Coolify resource,
  the DNS record, Uptime Kuma and deploy-freshness are not set up yet.
