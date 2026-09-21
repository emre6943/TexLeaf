// Refuses to run integration tests against anything but the local dev DB unless
// DBTEST=1 is set explicitly, so a stray DATABASE_URL never gets truncated.
export function assertLocalTestDb(): string {
  const url = process.env.DATABASE_URL ?? "";
  const local = url.includes("localhost:5441") || url.includes("127.0.0.1:5441");
  if (!local && process.env.DBTEST !== "1") {
    throw new Error(`Refusing to run DB tests against ${url || "(unset)"}; set DBTEST=1 to override.`);
  }
  return url;
}
