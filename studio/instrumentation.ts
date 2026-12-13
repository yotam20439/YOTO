/** Server errors reach the admin's phone (at most one per kind of error per hour). */
export async function register() {
  // the CPU meter (lib/cpu.ts): writes this instance's processor time once a minute while it's working
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { flushCpu } = await import("./lib/cpu");
  await flushCpu();
  setInterval(() => { flushCpu().catch(() => {}); }, 60_000).unref?.();
  // on Railway (one long-lived server), our own clock does what Vercel's cron does
  (await import("./lib/scheduler")).startScheduler();
}

export async function onRequestError(err: unknown, request: { path: string }) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { reportServerError } = await import("./lib/watch");
    await reportServerError(err, String(request?.path || "").split("?")[0].slice(0, 80));
  } catch (e) { console.error("report error", e); }
}
