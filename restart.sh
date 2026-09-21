#!/usr/bin/env bash
# TexLeaf local dev launcher.
#   ./restart.sh            — Postgres + migrate + Next dev on :3013
#   ./restart.sh --reset    — drop the DB volume, then start fresh
#   ./restart.sh --db       — Postgres only
#   ./restart.sh --web      — Next dev only (Postgres already up)
#   ./restart.sh --test     — Postgres + migrate + unit + integration tests, then exit
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"
MODE="${1:-default}"

case "$MODE" in
  --reset) echo "→ Dropping DB volume"; docker compose down -v; MODE="default" ;;
  --web)   exec pnpm --filter web dev ;;
  --db)    exec docker compose up -d postgres ;;
esac

echo "→ Starting Postgres"
docker compose up -d postgres
until docker compose exec -T postgres pg_isready -U texleaf -d texleaf >/dev/null 2>&1; do sleep 0.5; done
echo "  ✓ Postgres ready on :5441"

[ -d node_modules ] || pnpm install
[ -f apps/web/.env ] || { cp apps/web/.env.example apps/web/.env; echo "  ↳ created apps/web/.env from the example — fill in Firebase"; }

echo "→ Applying migrations"
pnpm --filter web db:migrate

if [ "$MODE" = "--test" ]; then
  pnpm typecheck && pnpm test:unit && pnpm test:integration
  exit 0
fi

echo "→ Next.js dev on :3013"
exec pnpm --filter web dev
