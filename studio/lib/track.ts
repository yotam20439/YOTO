import { cookies } from "next/headers";
import { q } from "./db";

const VID = "ys_vid";

/** Anonymous per-browser id (first-party cookie, no third parties), only for people who agreed to statistics
 *  cookies in the banner ("all"). Before a choice none is made; with "necessary" an old one is removed. */
export async function visitorId(create = true): Promise<string | null> {
  const jar = await cookies();
  const consent = jar.get("ys_consent")?.value;
  if (consent !== "all") {
    if (consent === "necessary" && jar.get(VID)) { try { jar.delete(VID); } catch {} }
    return null;
  }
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

/** The site's owners (ADMIN_EMAILS in Vercel): always admins, and nobody can take that away in the site. */
export function isOwner(email?: string | null) {
  const list = (process.env.ADMIN_EMAILS || "").toLowerCase().split(/[,\s]+/).filter(Boolean);
  return !!email && list.includes(email.toLowerCase());
}

/** Roles given in the admin page (users.role): "admin" or "librarian". Kept in memory, refreshed every minute and on every sign-in check. */
const ROLES = new Map<string, string>();
let rolesAt = 0;
export async function loadRoles(force = false) {
  if (!force && Date.now() - rolesAt < 3_000) return; // each route bundle keeps its own copy, so keep it fresh
  rolesAt = Date.now();
  try {
    const rows = await q("select lower(email) as email, role from users where role is not null");
    ROLES.clear();
    for (const r of rows) ROLES.set(r.email, r.role);
  } catch (e) { rolesAt = 0; console.error("roles", e); }
}
export const roleOf = (email?: string | null) => (isOwner(email) ? "owner" : (email && ROLES.get(email.toLowerCase())) || null);
export function isAdmin(email?: string | null) {
  return isOwner(email) || (!!email && ROLES.get(email.toLowerCase()) === "admin");
}
/** Library managers: hide or bring back library cards, set ages, topics and picks, handle reports there. Admins can too. */
export function isLibrarian(email?: string | null) {
  return isAdmin(email) || (!!email && ROLES.get(email.toLowerCase()) === "librarian");
}
