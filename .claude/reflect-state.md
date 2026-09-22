# Reflection State (managed by /reflect)

Do NOT edit manually — `/reflect` manages this file.

## Last Reflection
- Date: 2026-09-22
- Commit: 2bce92a (CLAUDE.md edited by this reflection, uncommitted; nothing pushed to origin)
- Branch: main
- Trigger: adhoc:foundation-state

## Outstanding Issues
- [ ] Repo never pushed — `git push -u origin main` once Emre decides to continue
- [ ] Firebase console: enable Google provider, add authorised domain `texleaf.versesoftware.org`
- [ ] Production deploy (CLAUDE.md "Remaining human steps"): Coolify compose resource, DNS, Build Variable ticks, sign-in grep, Kuma, deploy-freshness
- [ ] Plans 2–4 not written (spec tasks 4–9); plan 2 must verify bubblewrap inside Docker on the VPS first
- [ ] `isSafeProjectPath` rejects NFD names (no `\p{M}`) and accepts zero-width/bidi controls
- [ ] `/api/internal/*` still hits the cookie gate; allowlist the prefix when the sync service lands
- [ ] Expired `sessions` rows are never pruned
- [ ] Logout under cookie tossing clears the cookie but deletes no row (by design; document or fix)
- [ ] Unreferenced `public/*.svg` from create-next-app; `proxy.ts` matcher only exempts `_next/static`, `_next/image`, `favicon.ico`
