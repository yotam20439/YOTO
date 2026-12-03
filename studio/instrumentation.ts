/** Server errors reach the admin's phone (at most one per kind of error per hour). */
export async function register() {}

export async function onRequestError(err: unknown, request: { path: string }) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { reportServerError } = await import("./lib/watch");
    await reportServerError(err, String(request?.path || "").split("?")[0].slice(0, 80));
  } catch (e) { console.error("report error", e); }
}
