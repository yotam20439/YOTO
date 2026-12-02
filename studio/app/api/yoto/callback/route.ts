import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { currentUser, startReset } from "@/lib/auth";
import { exchangeCode, tokensFromCode, saveTokens, yotoSub, userByYotoSub } from "@/lib/yoto";
import { originOf } from "@/lib/http";
import { q } from "@/lib/db";
import { track } from "@/lib/track";

export async function GET(req: Request) {
  const origin = originOf(req);
  const p = new URL(req.url).searchParams;
  const jar = await cookies();
  let saved: any = {};
  try { saved = JSON.parse(jar.get("ys_oauth")?.value || "{}"); } catch {}
  jar.delete("ys_oauth");
  if (saved.m === "recover") {
    // forgot password: whoever just signed in to Yoto may choose a new password for the account connected to it
    if (p.get("error") || !p.get("code") || p.get("state") !== saved.s) return NextResponse.redirect(`${origin}/?recover=retry`);
    try {
      const t = await tokensFromCode(p.get("code")!, saved.v, origin);
      const sub = yotoSub(t.access_token);
      const id = sub ? await userByYotoSub(sub) : null;
      if (!id) return NextResponse.redirect(`${origin}/?recover=none`);
      await saveTokens(id, t);
      await startReset(id);
      await track("password_recover", { userId: id });
      return NextResponse.redirect(`${origin}/reset`);
    } catch (e) {
      console.error(e);
      return NextResponse.redirect(`${origin}/?recover=retry`);
    }
  }
  const u = await currentUser();
  if (!u) return NextResponse.redirect(`${origin}/`);
  const back = saved.b || "/home";
  if (p.get("error")) return NextResponse.redirect(`${origin}${back}${back.includes("?") ? "&" : "?"}yoto=denied`);
  if (!p.get("code") || p.get("state") !== saved.s) return NextResponse.redirect(`${origin}${back}${back.includes("?") ? "&" : "?"}yoto=retry`);
  try {
    await exchangeCode(u.id, p.get("code")!, saved.v, origin);
    await track("yoto_connect", { userId: u.id });
    await q("update jobs set status='processing' where user_id=$1 and status='needs_yoto'", [u.id]);
    return NextResponse.redirect(`${origin}${back}${back.includes("?") ? "&" : "?"}yoto=ok`);
  } catch (e) {
    console.error(e);
    return NextResponse.redirect(`${origin}${back}${back.includes("?") ? "&" : "?"}yoto=retry`);
  }
}
