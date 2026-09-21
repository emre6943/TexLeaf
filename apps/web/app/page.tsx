import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getUserFromCookie } from "@/lib/auth";
import { SignOutButton } from "@/components/sign-out-button";

export const dynamic = "force-dynamic";

export default async function Home() {
  // The proxy already redirects a cookie-less visitor; this second check is what
  // catches a cookie whose session has expired or been revoked, which the proxy
  // cannot see (it has no database). `?stale=1` tells the login page to clear that
  // dead cookie — a server component cannot — so the next visit is not bounced
  // through here again.
  const user = await getUserFromCookie((await headers()).get("cookie"));
  if (!user) redirect("/login?stale=1");

  return (
    <main className="flex flex-1 flex-col items-start gap-4 p-8">
      <h1 className="text-2xl font-semibold">Hello, {user.displayName}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">Your projects will appear here (plan 2)</p>
      <SignOutButton />
    </main>
  );
}
