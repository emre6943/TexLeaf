import { SignInButtons } from "@/components/sign-in-buttons";
import { safeNext } from "@/components/safe-next";

export const dynamic = "force-dynamic";

const first = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, stale } = await searchParams;

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-2xl font-semibold">Sign in to TexLeaf</h1>
      <SignInButtons next={safeNext(first(next))} stale={first(stale) === "1"} />
    </main>
  );
}
