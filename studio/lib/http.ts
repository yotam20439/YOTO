import { NextResponse } from "next/server";
import { currentUser, type User } from "./auth";

export const json = (data: any, status = 200) => NextResponse.json(data, { status });
export const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function requireUser(): Promise<User | NextResponse> {
  const u = await currentUser();
  return u || fail("צריך להתחבר מחדש", 401);
}
export function originOf(req: Request) {
  const h = req.headers;
  const proto = h.get("x-forwarded-proto") || "https";
  const host = h.get("x-forwarded-host") || h.get("host");
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}

/** The caller's network address (as Vercel passes it on). */
export function ipOf(req: Request): string {
  return (req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "").trim().slice(0, 64) || "unknown";
}

/** At most `max` times per `minutes` from one network address, for one kind of action. True when over the limit. */
export async function overLimit(req: Request, kind: string, max: number, minutes: number): Promise<boolean> {
  const { one, q } = await import("./db");
  const ip = ipOf(req);
  const n = await one(`select count(*)::int as n from events where type=$1 and path=$2 and ts > now() - ($3 || ' minutes')::interval`, [kind, ip, String(minutes)]);
  if (Number(n?.n) >= max) return true;
  await q("insert into events(type,path) values($1,$2)", [kind, ip]).catch(() => {});
  return false;
}
