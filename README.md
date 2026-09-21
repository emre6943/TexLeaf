# TexLeaf

Free Overleaf-style LaTeX editor. Real-time collaboration, sandboxed compiles, no paid tier — if
it helps you, there is a donate button.

**Status: pre-alpha, foundation only.** The workspace, the web app shell and the shared package
exist; the editor, the sync service and the compile service do not yet.

## Development

Node 22+ and pnpm 10 are required.

```bash
pnpm install          # install every workspace package
pnpm --filter web dev # Next.js dev server on http://localhost:3013
pnpm typecheck        # next typegen + tsc --noEmit across the workspace
pnpm test:unit        # vitest run across the workspace
pnpm test:integration # vitest DB tests (needs Docker; none yet)
pnpm lint             # eslint
pnpm build            # production build of apps/web
```

## License

MIT — see [LICENSE](LICENSE).
