/**
 * The product name, in one place. Also the smoke test for the workspace link:
 * `app/layout.tsx` imports it, so `next build` fails loudly if `@texleaf/shared`
 * ever stops resolving or transpiling — rather than plan 2 discovering it.
 */
export const APP_NAME = "TexLeaf";
