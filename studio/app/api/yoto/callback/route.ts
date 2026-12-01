import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { currentUser } from "@/lib/auth";
import { exchangeCode } from "@/lib/yoto";
import { originOf } from "@/lib/http";
import { q } from "@/lib/db";
import { track } from "@/lib/track";

export async function GET(req: Request) {
  const origin = originOf(req);
  const u = await currentUser();
  if (!u) return NextResponse.redirect(`${origin}/`);
  const p = new URL(req.url).searchParams;
  const jar = await cookies();
  let saved: any = {};
  try { saved = JSON.parse(jar.get("ys_oauth")?.value || "{}"); } catch {}
  jar.delete("ys_oauth");
  const back = saved.b || "/home";
  if (p.get("error")) return NextResponse.redirect(`${origin}${back}?yoto=denied`);
  if (!p.get("code") || p.get("state") !== saved.s) return NextResponse.redirect(`${origin}${back}?yoto=retry`);
  try {
    await exchangeCode(u.id, p.get("code")!, saved.v, origin);
    await track("yoto_connect", { userId: u.id });
    await q("update jobs set status='processing' where user_id=$1 and status='needs_yoto'", [u.id]);
    return NextResponse.redirect(`${origin}${back}?yoto=ok`);
  } catch (e) {
    console.error(e);
    return NextResponse.redirect(`${origin}${back}?yoto=retry`);
  }
}
