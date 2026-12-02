import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { q } from "@/lib/db";

/** The visitor picked a language: remembered in this browser, and in the account so other devices follow. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const lang = body?.lang === "en" ? "en" : body?.lang === "he" ? "he" : null;
  if (!lang) return NextResponse.json({ error: "bad lang" }, { status: 400 });
  const u = await currentUser();
  // "keep": save this browser's earlier choice to the account only if the account has none yet
  if (u) await q(body?.keep ? "update users set lang=$2 where id=$1 and lang is null" : "update users set lang=$2 where id=$1", [u.id, lang]);
  const res = NextResponse.json({ ok: true });
  res.cookies.set("ys_lang", lang, { path: "/", maxAge: 31536000, sameSite: "lax" });
  return res;
}
