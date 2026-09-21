# TexLeaf web — Coolify deploy image. Single stage on purpose: db:migrate runs at
# container start via tsx, so the runtime needs the full dependency tree.
FROM node:22-slim
WORKDIR /app
RUN corepack enable

# Workspace manifests first, for layer caching.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile

ENV NODE_ENV=production
COPY . .

# `next build` inlines every NEXT_PUBLIC_* value at build time, and a build arg only
# reaches the build if the Dockerfile DECLARES it. Ticking "Build Variable" in Coolify
# is necessary but not sufficient: without these ARGs, Docker discards the values and
# the bundle ships empty strings (the Google sign-in button silently disappears).
# FIREBASE_SERVICE_ACCOUNT_B64 is deliberately NOT here: build args are readable in
# the image history, and it is only ever needed at runtime.
ARG NEXT_PUBLIC_FIREBASE_API_KEY
ARG NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
ARG NEXT_PUBLIC_FIREBASE_PROJECT_ID
ARG NEXT_PUBLIC_FIREBASE_APP_ID
ARG NEXT_PUBLIC_APPLE_SIGNIN
ARG NEXT_PUBLIC_DONATE_URL

# Coolify deploys main on every push with no CI in front of it, so the gate lives
# here: a red typecheck or unit suite MUST fail the image build. Integration tests
# need Postgres and run in ./restart.sh --test, never in the image.
RUN pnpm typecheck && pnpm test:unit && pnpm --filter web build

ENV PORT=3013
EXPOSE 3013
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3013/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

WORKDIR /app/apps/web
# `exec` so Next is PID 1 and receives SIGTERM (see PdfToExcel's Dockerfile for the
# deploy-SIGKILLs-in-flight-requests incident this prevents). If migrate fails the
# container exits before the healthcheck passes and Coolify keeps the old one serving.
CMD ["sh", "-c", "pnpm db:migrate && exec node node_modules/next/dist/bin/next start --port 3013"]
