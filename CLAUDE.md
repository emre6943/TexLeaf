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
├── docker-compose.yml         # dev Postgres — not yet present (plan 2)
├── restart.sh                 # db + sync + web in one go — not yet present (plan 3)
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

`./restart.sh [--reset|--db|--web|--test]` arrives with Task 3 and becomes the everyday launcher.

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
once the Coolify app exists (Task 4).

**Never deploy to production without explicit approval.**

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
