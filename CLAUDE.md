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
└── packages/shared/           # path validation + constants today; zod schemas and the log parser arrive with plans 2-3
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
| Sessions | Own `sessions` table; httpOnly cookie, SameSite=Lax, 30 days. Named `__Host-texleaf_session` in production, `texleaf_session` elsewhere (see below) |
| Route guard | `withUser()` from `lib/auth.ts` wraps a handler — a *thrown* `Response` becomes a 500 in the App Router, so the guard returns the 401 instead of throwing it. It also runs the Origin check on mutating methods |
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
| `INTERNAL_SECRET` | runtime only; `x-internal-secret` for `/api/internal/*`. Unset ⇒ that prefix is denied entirely |

⚠️ **The "Build Variable" trap, and its second half.** Every `NEXT_PUBLIC_*` value is inlined by
`next build`, which runs *inside the image build*. Getting a value in there takes **two** things,
and both are load-bearing:

1. **Build Variable** ticked on the variable in Coolify — that is what passes it to the build at
   all. Still required.
2. A matching `build.args` entry in `docker-compose.prod.yml` **and** a matching `ARG` line in
   `apps/web/Dockerfile`. These are what *consume* it: Docker silently discards a build arg the
   Dockerfile never declares, so a correctly-ticked variable still lands as an empty string.

Miss either half and the browser bundle ships `""`: the Google sign-in button silently disappears
in production, with no error in any log. `FIREBASE_SERVICE_ACCOUNT_B64` is deliberately **not** an
`ARG` — build args are readable in `docker history`, and it is only needed at runtime.

⚠️ **`APP_ORIGIN` must equal the exact origin the app is served on**, scheme and host included
(`https://texleaf.versesoftware.org`, no trailing slash, not the apex, not `http://`). The
Origin/CSRF check lives in **`lib/origin.ts`** (`originAllowed`), called by `withUser` and by each
`/api/auth/*` route, and compares against it — so a mismatch makes **every mutating route 403**
while GETs keep working, which reads as "sign-in is broken" rather than as a config error.

### Remaining human steps (Task 4)

Nothing below can be done from this repo; all of it waits on Emre.

1. Create the Coolify **Docker Compose** resource as described above, with the FQDN on `web`.
2. Set every variable in the table, **ticking Build Variable on all six `NEXT_PUBLIC_*` rows**.
3. Add an A record for `texleaf.versesoftware.org` in the `versesoftware.org` zone pointing at the
   VPS.
4. Add `texleaf.versesoftware.org` to the Firebase console's authorised domains.
5. Deploy, then **prove the sign-in button actually rendered** — this is the only check that
   catches the build-arg trap, and it is invisible to any health probe:

   ```bash
   curl -s https://texleaf.versesoftware.org/login | grep -q "Continue with Google" && echo OK
   ```

   The same grep is how the image is verified locally before a deploy:

   ```bash
   docker build -f apps/web/Dockerfile \
     --build-arg NEXT_PUBLIC_FIREBASE_API_KEY=x \
     --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=x \
     --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID=x \
     --build-arg NEXT_PUBLIC_FIREBASE_APP_ID=x -t texleaf-web .
   docker run --rm -d --name texleaf-web-check -p 3013:3013 \
     -e DATABASE_URL=postgres://texleaf:texleaf@host.docker.internal:5441/texleaf \
     -e APP_ORIGIN=http://localhost:3013 texleaf-web
   curl -s localhost:3013/login | grep -q "Continue with Google" && echo OK
   docker rm -f texleaf-web-check
   ```

6. Add an Uptime Kuma monitor and a deploy-freshness entry.

## Identity and sessions

A handful of decisions here are deliberate and easy to "fix" wrongly.

**The session cookie is `__Host-`-prefixed in production** — a deviation from the spec's flat
`texleaf_session`, recorded here because it is load-bearing. TexLeaf shares the
`versesoftware.org` apex with every other app on the VPS; a compromised sibling can set a
`Domain=.versesoftware.org` cookie called `texleaf_session`, the browser then sends two cookies of
that name, and the server has no way to tell which is ours. That is cookie tossing. The `__Host-`
prefix is browser-enforced: such a cookie may only be set with `Secure`, `Path=/` and **no
`Domain`**, so a sibling host cannot set it at all. Development keeps the plain name because
`__Host-` requires `Secure` and `http://localhost:3013` is not. `sessionCookieName(nodeEnv)` in
`lib/session-constants.ts` is the one place this is decided. As a second layer,
`readSessionCookie` returns `null` when it sees more than one cookie of the name — neither can be
trusted, so the user signs in again.

**`users.email` is deliberately NOT unique.** Google and Apple hand out different `firebase_uid`s
for the same human, so one person legitimately owns several rows with the same address; the unique
key is `firebase_uid`. Plan 2's share-by-email must therefore look up the **most recent** user by
email (`order by created_at desc limit 1`) rather than assume one row — a `unique` constraint added
later would break Apple sign-in for anyone who first used Google.

**An unverified email is rejected at exchange.** `verifyFirebaseIdToken` throws when
`email_verified === false`, because plan 2 shares projects *by email* and an unverified address is
an unclaimed one. A missing claim is allowed through: Google and Apple both set it, and absence is
not an assertion of "unverified".

**`/api/internal/*` is the service-to-service surface** (plan 3: the Hocuspocus sync service).
`proxy.ts` requires `x-internal-secret` to equal `INTERNAL_SECRET`, compared character-by-character
so the secret is not leaked through timing. With `INTERNAL_SECRET` unset the whole prefix is denied
— an unconfigured deploy must not expose it. A valid secret currently still meets the session-cookie
gate; when the sync service lands, add the prefix to the logged-out allowlist in `proxy.ts`.

## Environment Variables

See `apps/web/.env.example`. No `.env` file is ever committed.

## Testing

Tests are vitest, split in two:

- `test:unit` — pure logic (path validation, log parsing, session primitives, Y.Doc round-trips).
  No Docker, no network.
- `test:integration` — Postgres-backed `*.dbtest.ts` files, run against the local dev database.
  `tests/guard.ts` refuses to run them against anything but `localhost:5441` unless `DBTEST=1` is
  set by hand, so the script must NOT set that variable itself. Two files exist today:
  `tests/db.dbtest.ts` (schema round-trip) and `tests/auth-exchange.dbtest.ts` (the whole
  sign-in → `/api/me` → logout path, plus cross-origin, expired-session and cookie-tossing cases).

Component tests are `*.test.tsx` and opt into jsdom with a `// @vitest-environment jsdom`
docblock; everything else runs in `node`.

The Docker image build gates on `typecheck` + `test:unit` only, because integration tests need a
live Postgres and cannot run inside an image build. `./restart.sh --test` runs both locally.

## Where this stands (read this first when resuming)

Last touched **2026-09-22**. Emre has not decided whether to continue; this section is the map
back in.

- **What exists**: plan 1 of 4 (the foundation) — workspace, DB layer, Firebase → cookie auth,
  CSRF gate, Dockerfile + Coolify compose. 14 commits on local `main`, tree clean, **never
  pushed** (`origin` is set to `git@github.com-emre:emre6943/TexLeaf.git`, the public repo exists
  and is empty). 26 unit + 9 integration tests green; the image builds and runs locally.
- **What does not exist**: `apps/sync`, `apps/compiler`, projects/files, the editor, sharing —
  everything a user would see. The signed-in landing page says "Your projects will appear here".
- **Design + plans**: spec `GigaChad/docs/superpowers/specs/2026-09-21-texleaf-design.md`;
  plan 1 `GigaChad/docs/superpowers/plans/2026-09-21-texleaf-v1.md`. Plans 2 (files + compiler
  sandbox), 3 (editor + Hocuspocus real-time) and 4 (sharing + donate polish) are **not written**;
  the spec's "Implementation order" tasks 4–9 are their outline.
- **Firebase**: project `texleaf` exists, web app registered, service account
  `texleaf-admin@texleaf.iam.gserviceaccount.com` with its key in the local `apps/web/.env` only.
  **Google sign-in is NOT enabled** — the console's Authentication → Get started → Google step
  has to be clicked by a human (the API refuses: it needs billing or a console-created OAuth
  client). Until then nobody can sign in, locally or in production. Apple needs a Services ID
  and is off.
- **Nothing is deployed.** No Coolify resource, no DNS record, no Kuma monitor.
- **To resume**: enable Google in Firebase → `./restart.sh` → sign in at `localhost:3013` → push
  `main` → do "Remaining human steps" below → write plan 2 from the spec.

## Status log

- **2026-09-21** — foundation plan started. Repository, pnpm workspace, `apps/web` scaffold and
  `packages/shared` (`isSafeProjectPath`) in place; nothing deployed.
- **2026-09-21** — foundation code complete (auth, DB, Dockerfile); production deploy pending
  approval. The image builds and runs locally against the dev Postgres (`/api/health` →
  `{"status":"ok"}`, `/api/health/ready` → `{"status":"ok","db":"ok"}`); the Coolify resource,
  the DNS record, Uptime Kuma and deploy-freshness are not set up yet.
- **2026-09-21** — final-review fix wave: `NEXT_PUBLIC_*` build args declared in the Dockerfile and
  compose (without them Coolify's Build Variables were silently discarded), `__Host-` session
  cookie, Origin check moved into `withUser`, verified-email gate, `/api/internal/*` secret gate,
  Unicode-aware path validation, a proxy unit suite and React wired into vitest.
