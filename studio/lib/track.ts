import { cookies } from "next/headers";
import { q } from "./db";

const VID = "ys_vid";

/** Anonymous per-browser id (first-party cookie, no third parties). */
export async function visitorId(create = true): Promise<string | null> {
  const jar = await cookies();
  let v = jar.get(VID)?.value || null;
  if (!v && create) {
    v = Buffer.from(crypto.getRandomValues(new Uint8Array(9))).toString("base64url");
    try { jar.set(VID, v, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 365 * 24 * 3600 }); } catch {}
  }
  return v;
}

/** Records one event. Never throws: analytics must not break the app. */
export async function track(type: string, opts: { userId?: string | null; path?: string; meta?: any; visitor?: string | null } = {}) {
  try {
    const visitor = opts.visitor !== undefined ? opts.visitor : await visitorId(true).catch(() => null);
    await q("insert into events(type,user_id,visitor,path,meta) values($1,$2,$3,$4,$5)", [
      type, opts.userId || null, visitor, opts.path || null, opts.meta ? JSON.stringify(opts.meta) : null,
    ]);
  } catch (e) {
    console.error("track", e);
  }
}

export function isAdmin(email?: string | null) {
  const list = (process.env.ADMIN_EMAILS || "").toLowerCase().split(/[,\s]+/).filter(Boolean);
  return !!email && list.includes(email.toLowerCase());
}
