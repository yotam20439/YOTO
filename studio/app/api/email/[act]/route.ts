import { NextResponse } from "next/server";
import { readMailLink, setEmailOk } from "@/lib/mail";
import { siteUrl } from "@/lib/site";

/** The links in our emails: stop emails (unsub) or agree to them (optin). GET from the link; POST is the mail app's one-click stop. */
async function act(req: Request, params: Promise<{ act: string }>) {
  const { act } = await params;
  if (act !== "unsub" && act !== "optin") return null;
  const uid = await readMailLink(new URL(req.url).searchParams.get("t") || "", act);
  if (uid) await setEmailOk(uid, act === "optin", "email-link");
  return { act, ok: !!uid };
}
export async function GET(req: Request, { params }: { params: Promise<{ act: string }> }) {
  const r = await act(req, params);
  return NextResponse.redirect(`${siteUrl(new URL(req.url).origin)}/email?done=${r?.ok ? r.act : "bad"}`, 303);
}
export async function POST(req: Request, { params }: { params: Promise<{ act: string }> }) {
  const r = await act(req, params);
  return new Response(r?.ok ? "ok" : "bad link", { status: r?.ok ? 200 : 400 });
}
