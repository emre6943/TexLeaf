# TexLeaf

Free, MIT-licensed Overleaf alternative: a browser LaTeX editor with real-time multi-user editing,
sandboxed server-side compiles and a live PDF preview. No paid tier and no feature gate — one
donation link is the only monetisation.

⚠️ **This repository is public** (`emre6943/TexLeaf`). Everything committed here, this file
included, is world-readable: no secrets, credentials or private notes.

## Status

Foundation only (plan 1 of 4): pnpm workspace, `apps/web` with the DB layer, Firebase → cookie
auth and the CSRF gate, `packages/shared` (path validation), plus the Dockerfile and Coolify
compose. `apps/sync`, `apps/compiler`, projects/files, the editor and sharing do not exist yet.
Nothing is deployed. `main` is pushed.

- Design spec and plan 1 live in the private GigaChad vault:
  `docs/superpowers/specs/2026-09-21-texleaf-design.md` and `docs/superpowers/plans/2026-09-21-texleaf-v1.md`.
  Plans 2 (files + compiler sandbox), 3 (editor + Hocuspocus) and 4 (sharing + donate) are not
  written; the spec's "Implementation order" tasks 4–9 outline them.
- Google sign-in is not enabled in the `texleaf` Firebase project — a human must click
  Authentication → Get started → Google in the console. Until then nobody can sign in.

## Dev

```bash
./restart.sh            # Postgres (:5441) + migrations + Next dev on http://localhost:3013
./restart.sh --test     # Postgres + migrations + unit and integration tests
./restart.sh --reset    # drops the DB volume, then starts fresh
```

- `apps/web` is Next.js 16 — see `apps/web/AGENTS.md` before writing app code.
- `pnpm test:unit` needs no Docker. `pnpm test:integration` runs `*.dbtest.ts` against the local
  DB; `tests/guard.ts` refuses any database but `localhost:5441` unless `DBTEST=1` is set by hand,
  so no script may set that variable itself.
- Component tests opt into jsdom with a `// @vitest-environment jsdom` docblock; the rest run in `node`.

## Rules

- **Never deploy to production without explicit approval.** Push to `main` will auto-deploy once
  the Coolify resource exists. Runbook, env table and the two deploy traps (`NEXT_PUBLIC_*` build
  args, exact `APP_ORIGIN`): `docs/deployment.md`.
- **The compile sandbox is the security boundary.** `apps/compiler` runs TeX Live + `latexmk`
  under bubblewrap, never on the proxy network; user LaTeX is untrusted code. Plan 2 must verify
  bubblewrap works inside Docker on the VPS before building on it.
- The Docker image build is the only CI: it gates on `typecheck` + `test:unit`.

## Planned architecture

Next.js 16 + React 19 + Tailwind v4; Postgres 18 + Drizzle with hand-reviewed SQL migrations;
Firebase Auth (Google + Apple) verified server-side, then an own `sessions` table behind a 30-day
httpOnly cookie; Yjs over a Hocuspocus service (`apps/sync`), one Y.Doc per text file; Cloudflare
R2 for binaries and built PDFs, text in Postgres as Yjs docs; one Coolify compose project.

## Identity decisions that are easy to "fix" wrongly

- **`__Host-texleaf_session` in production** (plain `texleaf_session` in dev, where `Secure` is
  impossible). TexLeaf shares the `versesoftware.org` apex with sibling apps, and the prefix stops
  a sibling from tossing a same-named cookie. `readSessionCookie` treats two cookies of the name
  as signed out. `sessionCookieName` in `lib/session-constants.ts` is the one place this is decided.
- **`users.email` is deliberately not unique** — Google and Apple give one human different
  `firebase_uid`s. Share-by-email (plan 2) must take the most recent user by email; a unique
  constraint would break Apple sign-in for anyone who first used Google.
- **Unverified emails are rejected at exchange** (`email_verified === false`), because sharing is by
  email. A missing claim is allowed through.
- **`withUser()` (`lib/auth.ts`) returns the 401 rather than throwing it** — a thrown `Response`
  becomes a 500 in the App Router. It also runs the Origin check on mutating methods.
- **`/api/internal/*` is service-to-service** (for `apps/sync`): `proxy.ts` requires
  `x-internal-secret` = `INTERNAL_SECRET`, compared in constant time, and denies the prefix when the
  secret is unset. It still meets the session-cookie gate; add the prefix to the logged-out
  allowlist in `proxy.ts` when the sync service lands.
