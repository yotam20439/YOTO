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
