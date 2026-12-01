import { after } from "next/server";
import { internalSecret } from "./auth";

/** Fire-and-forget the next processing slice so work continues even if no browser is open. */
export function kick(origin: string, jobId: string) {
  const base = (process.env.APP_URL || origin).replace(/\/$/, "");
  after(async () => {
    try {
      await fetch(`${base}/api/jobs/${jobId}/tick`, { method: "POST", headers: { "x-internal": internalSecret() }, signal: AbortSignal.timeout(8000) });
    } catch {}
  });
}
