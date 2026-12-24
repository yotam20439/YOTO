/**
 * The server's secret (SESSION_SECRET): it signs sign-ins and links and seals the Yoto tokens and backups.
 * On a hosted server (Railway, Vercel) it must be set: a missing one is an error, never a quiet stand-in that
 * anyone reading this public code could reproduce. Only a developer's own machine gets a stand-in.
 */
export function sessionSecret(devFallback = "dev-secret-change-me"): string {
  const s = process.env.SESSION_SECRET;
  if (s) return s;
  if (process.env.RAILWAY_ENVIRONMENT || process.env.VERCEL) throw new Error("SESSION_SECRET is not set on this server");
  return devFallback;
}
