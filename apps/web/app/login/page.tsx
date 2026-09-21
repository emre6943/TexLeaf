import { SignInButtons } from "@/components/sign-in-buttons";
import { safeNext } from "@/components/safe-next";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  const raw = Array.isArray(next) ? next[0] : next;

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-2xl font-semibold">Sign in to TexLeaf</h1>
      <SignInButtons next={safeNext(raw)} />
    </main>
  );
}
