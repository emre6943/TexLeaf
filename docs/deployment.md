# Deployment

Target: Contabo VPS via Coolify at `https://texleaf.versesoftware.org`. Nothing is deployed yet,
and no production deploy happens without Emre's explicit approval.

## The image

`apps/web/Dockerfile`, built with the **repo root as context** (the workspace lockfile and
`packages/shared` live there):

```bash
docker build -f apps/web/Dockerfile -t texleaf-web .
```

- **Single stage on purpose.** `pnpm db:migrate` runs `tsx lib/db/migrate.ts` at container start,
  so the runtime image keeps the dev dependency tree. A slimmer multi-stage image would first have
  to move migrations elsewhere.
- **The build is the CI.** Coolify deploys `main` on every push with nothing in front of it, so
  the gate lives in the image: `pnpm typecheck && pnpm test:unit && pnpm --filter web build`. A red
  gate fails the build and Coolify keeps the old container serving. `pnpm test:integration` needs
  a live Postgres and must never run in the image; it runs in `./restart.sh --test`.
- Listens on 3013. `HEALTHCHECK` uses `node -e "fetch(...)"` because `node:22-slim` has no `curl`.
  `CMD` uses `exec` so Next is PID 1 and receives Coolify's `SIGTERM`.

## The Coolify resource

Type **Docker Compose**, repo `emre6943/TexLeaf`, branch `main`, compose file
`docker-compose.prod.yml`, FQDN `https://texleaf.versesoftware.org` on the `web` service, port
3013. Coolify writes the Traefik labels from the FQDN — none are hand-written. Services: `web` and
`db` (postgres:18-alpine, named volume `texleaf-pg`).

| Variable | Notes |
|---|---|
| `POSTGRES_PASSWORD` | `openssl rand -base64 32`; the compose file builds `DATABASE_URL` from it |
| `APP_ORIGIN` | not a Coolify variable — a literal in `docker-compose.prod.yml`; change it there |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Build Variable |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Build Variable |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Build Variable |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Build Variable |
| `NEXT_PUBLIC_APPLE_SIGNIN` | Build Variable, optional |
| `NEXT_PUBLIC_DONATE_URL` | Build Variable, optional |
| `FIREBASE_SERVICE_ACCOUNT_B64` | runtime only; never committed, deliberately not an `ARG` (build args show in `docker history`) |
| `INTERNAL_SECRET` | runtime only; `x-internal-secret` for `/api/internal/*`. Unset ⇒ the prefix is denied |

⚠️ **The Build Variable trap.** Every `NEXT_PUBLIC_*` value is inlined by `next build` inside the
image build, and reaching it takes two things: **Build Variable** ticked in Coolify, *and* a
matching `build.args` entry in `docker-compose.prod.yml` plus an `ARG` in `apps/web/Dockerfile`
(Docker silently drops an undeclared build arg). Miss either and the bundle ships `""`: the Google
sign-in button silently disappears in production with no error anywhere.

⚠️ **`APP_ORIGIN` must equal the exact served origin** (`https://texleaf.versesoftware.org`, no
trailing slash, not the apex, not `http://`). `originAllowed` in `lib/origin.ts` compares against
it, so a mismatch 403s every mutating route while GETs work — it reads as "sign-in is broken".

## First deploy (waits on Emre)

1. Create the Coolify Docker Compose resource as above, FQDN on `web`.
2. Set every variable, ticking Build Variable on all six `NEXT_PUBLIC_*` rows.
3. Add an A record for `texleaf.versesoftware.org` in the `versesoftware.org` zone → the VPS.
4. Add `texleaf.versesoftware.org` to the Firebase console's authorised domains.
5. Deploy, then prove the sign-in button rendered — the only check that catches the build-arg
   trap, invisible to any health probe:

   ```bash
   curl -s https://texleaf.versesoftware.org/login | grep -q "Continue with Google" && echo OK
   ```

   The same check verifies the image locally before a deploy:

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
