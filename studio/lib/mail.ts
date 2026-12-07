import { SignJWT, jwtVerify } from "jose";
import { q, one } from "./db";
import { siteUrl } from "./site";

/**
 * Email, kept to a minimum: only to people who agreed (users.email_ok), plus at most one email ever that asks someone
 * who didn't agree yet whether they'd like occasional emails (kind "ask"), sent only when the admin presses the button.
 * No newsletter and no regular updates: everything happens on the site and in the app.
 * Every email carries a one-click link to stop (users.email_unsub: never write again, not even to ask).
 * Sending goes through SMTP (SMTP_URL, e.g. smtps://user:app-password@smtp.gmail.com:465), from EMAIL_FROM.
 */

const key = () => new TextEncoder().encode(`mail:${process.env.SESSION_SECRET || "dev-secret"}`);
export const mailReady = () => !!process.env.SMTP_URL;
const base = () => siteUrl("https://stud-yo.vercel.app");

/** A link that acts for this user without signing in: stop emails, or agree to them. Doesn't expire (an old email's link must still work). */
export async function mailLink(userId: string, act: "unsub" | "optin") {
  const t = await new SignJWT({ sub: userId, act }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().sign(key());
  return `${base()}/api/email/${act}?t=${t}`;
}
export async function readMailLink(token: string, act: string): Promise<string | null> {
  try { const { payload } = await jwtVerify(token, key()); return payload.act === act ? String(payload.sub) : null; } catch { return null; }
}

export async function setEmailOk(userId: string, ok: boolean, how: string) {
  await q("update users set email_ok=$2, email_ok_at=$3, email_unsub=$4 where id=$1", [userId, ok, Date.now(), !ok]);
  await (await import("./track")).track(ok ? "email_optin" : "email_unsub", { userId, meta: { how } });
}

let transport: any = null;
async function smtp() {
  if (!transport) transport = (await import("nodemailer")).default.createTransport(process.env.SMTP_URL!);
  return transport;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

type Card = { id: string; title: string; tracks: number };
type Mail = { hello: string; intro: string; cards?: Card[]; cta?: [string, string]; ask?: string; unsub: string };

/** A short, plain email in the site's colors, right-to-left for Hebrew. */
function render(lang: "he" | "en", m: Mail, unsubUrl: string, optinUrl?: string) {
  const he = lang === "he";
  const dir = he ? "rtl" : "ltr", align = he ? "right" : "left";
  const cards = (m.cards || []).map((c) => `
    <tr><td style="padding:6px 0"><a href="${base()}/c/${c.id}?from=mail" style="display:block;text-decoration:none;color:#2a2140;border:3px solid #2a2140;border-radius:16px;background:#fff;padding:10px 12px">
      <table role="presentation" style="width:100%;border-collapse:collapse" dir="${dir}"><tr>
        <td style="width:64px"><img src="${base()}/api/img/library/${c.id}" width="46" height="73" alt="" style="border-radius:8px;display:block"></td>
        <td style="text-align:${align};font:600 16px Arial,sans-serif">${esc(c.title)}<br><span style="font-weight:400;font-size:13px;color:#6b6080">${c.tracks ? (he ? (c.tracks === 1 ? "רצועה אחת · " : `${c.tracks} רצועות · `) : (c.tracks === 1 ? "1 track · " : `${c.tracks} tracks · `)) : ""}${he ? "הוספה בלחיצה" : "add in one tap"}</span></td>
      </tr></table></a></td></tr>`).join("");
  const btn = (href: string, label: string, pink = true) => `<a href="${href}" style="display:inline-block;background:${pink ? "#ff5c8a" : "#fff"};color:${pink ? "#fff" : "#2a2140"};border:3px solid #2a2140;border-radius:99px;padding:10px 22px;font:700 16px Arial,sans-serif;text-decoration:none">${esc(label)}</a>`;
  const html = `<!DOCTYPE html><html lang="${lang}" dir="${dir}"><body style="margin:0;background:#fff8e6;padding:24px 12px">
  <table role="presentation" dir="${dir}" style="max-width:520px;margin:0 auto;border-collapse:collapse;background:#fff3d6;border:3px solid #2a2140;border-radius:22px">
    <tr><td style="height:10px;background:linear-gradient(90deg,#ee6a8d 20%,#f6d35b 20% 40%,#7cc7e8 40% 60%,#7ddba0 60% 80%,#9a6ee0 80%);border-radius:19px 19px 0 0"></td></tr>
    <tr><td style="padding:20px 22px;text-align:${align};font:16px/1.55 Arial,sans-serif;color:#2a2140">
      <div style="font:800 20px Arial,sans-serif;margin-bottom:12px">Yoto <span style="color:#ff5c8a">Studio</span></div>
      <p style="margin:0 0 10px">${esc(m.hello)}</p>
      <p style="margin:0 0 14px">${esc(m.intro)}</p>
      ${cards ? `<table role="presentation" style="width:100%;border-collapse:collapse">${cards}</table>` : ""}
      ${m.cta ? `<p style="margin:16px 0 4px;text-align:center">${btn(m.cta[1], m.cta[0])}</p>` : ""}
      ${m.ask && optinUrl ? `<div style="margin:18px 0 0;padding:12px 14px;background:#fff;border:2px dashed #2a2140;border-radius:14px">${esc(m.ask)}<p style="margin:10px 0 0">${btn(optinUrl, he ? "כן, אפשר" : "Yes, that's fine", false)}</p></div>` : ""}
      <p style="margin:20px 0 0;font-size:12px;color:#6b6080">${esc(m.unsub)} <a href="${unsubUrl}" style="color:#6b6080">${he ? "להסרה מקבלת מיילים" : "Stop these emails"}</a></p>
    </td></tr></table></body></html>`;
  const text = [m.hello, m.intro, ...(m.cards || []).map((c) => `• ${c.title}: ${base()}/c/${c.id}?from=mail`), m.cta ? `${m.cta[0]}: ${m.cta[1]}` : "",
    m.ask && optinUrl ? `${m.ask} ${optinUrl}` : "", `${m.unsub} ${unsubUrl}`].filter(Boolean).join("\n\n");
  return { html, text };
}

async function send(u: any, subject: string, html: string, text: string, unsubUrl: string) {
  const t = await smtp();
  await t.sendMail({
    from: process.env.EMAIL_FROM || `Yoto Studio <${(process.env.SMTP_URL || "").match(/\/\/([^:]+)/)?.[1]?.replace("%40", "@") || "no-reply@example.com"}>`,
    to: u.email, subject, html, text,
    headers: { "List-Unsubscribe": `<${unsubUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  });
}

/** A few ready cards someone can start with: liked and added, in their language. */
async function picksFor(lang: "he" | "en", n = 3): Promise<Card[]> {
  const rows = await q(`select id, title, tracks, preview from library where not hidden order by pick desc, likes desc, adds desc limit 40`);
  const heb = (s: string) => /[֐-׿]/.test(s);
  const len = (v: any) => { try { return (typeof v === "string" ? JSON.parse(v) : v || []).length; } catch { return 0; } };
  return rows.filter((r) => (lang === "he") === heb(r.title)).slice(0, n).map((r) => ({ id: r.id, title: r.title, tracks: len(r.tracks) || len(r.preview) }));
}

/**
 * Someone who connected Yoto a day ago or more and hasn't made a card yet. With ask=true (the one-time question,
 * for someone who didn't agree to emails), the email also asks whether occasional emails are fine.
 */
export async function sendStarter(userId: string, ask: boolean) {
  const u = await one("select id, name, email, lang, email_ok, email_unsub, blocked from users where id=$1", [userId]);
  if (!u || u.blocked || u.email_unsub || (!ask && !u.email_ok)) return false;
  const kind = ask ? "ask" : "starter";
  if (!(await one("insert into email_log(user_id, kind, ts) values($1,$2,$3) on conflict do nothing returning ts", [u.id, kind, Date.now()]))) return false;
  if (ask) await q("insert into email_log(user_id, kind, ts) values($1,'starter',$2) on conflict do nothing", [u.id, Date.now()]);
  const lang: "he" | "en" = u.lang === "en" ? "en" : "he";
  const first = String(u.name || "").split(/\s+/)[0];
  const cards = await picksFor(lang);
  const he = lang === "he";
  const m: Mail = {
    hello: he ? `היי ${first},` : `Hi ${first},`,
    intro: he ? "ראינו שחיברתם את ה-Yoto ל-Yoto Studio, אבל עוד לא נוצר כרטיס. הכי קל להתחיל מכרטיס מוכן מהספרייה: לוחצים, והוא בנגן תוך דקה." : "You connected your Yoto to Yoto Studio, but no card was made yet. The easiest start is a ready card from the library: tap it, and it's on the player in a minute.",
    cards, cta: [he ? "או יוצרים כרטיס מפודקאסט שאתם אוהבים" : "Or make a card from a podcast you love", `${base()}/new?from=mail`],
    ask: ask ? (he ? "אפשר לשלוח לכם מדי פעם מייל קצר כזה? רק תזכורת או עדכון חשוב, בלי ניוזלטר ובלי עדכונים קבועים: כל השאר קורה באתר ובאפליקציה." : "May we send you a short email like this once in a while? Only a reminder or an important update, no newsletter and no regular updates: everything else happens on the site and in the app.") : undefined,
    unsub: ask ? (he ? "המייל הזה נשלח פעם אחת בלבד, כי נרשמתם ל-Yoto Studio. בלי אישור שלכם לא נשלח עוד." : "This email is sent only once, because you signed up to Yoto Studio. Without your yes we won't send more.")
      : (he ? "קיבלתם את המייל כי הסכמתם לקבל מאיתנו מדי פעם מייל קצר." : "You got this because you agreed to an occasional short email from us."),
  };
  const unsubUrl = await mailLink(u.id, "unsub");
  const { html, text } = render(lang, m, unsubUrl, ask ? await mailLink(u.id, "optin") : undefined);
  try {
    await send(u, he ? "הכרטיס הראשון שלכם מחכה 🎧" : "Your first Yoto card is waiting 🎧", html, text, unsubUrl);
    await (await import("./track")).track("email_sent", { userId: u.id, meta: { kind } });
    return true;
  } catch (e) {
    console.error("mail send", e);
    await q("delete from email_log where user_id=$1 and kind=$2", [u.id, kind]);
    return false;
  }
}

/** People who connected Yoto at least a day ago and have no card (made here or added from the library). */
const STARTERS = `select u.id from users u
  where not u.blocked and not u.email_unsub
    and exists (select 1 from yoto_tokens t where t.user_id=u.id)
    and u.created_at < now() - interval '1 day'
    and not exists (select 1 from cards c where c.user_id=u.id)
    and not exists (select 1 from email_log l where l.user_id=u.id and l.kind in ('starter','ask'))`;

/** The daily round (from the evening cron): the starter email to those who agreed. */
export async function starterRound() {
  // the test site's copy of the data holds real people's emails: nothing goes out from there
  if (!mailReady() || (await import("./env")).IS_STAGING) return 0;
  let n = 0;
  for (const r of await q(`${STARTERS} and u.email_ok limit 40`)) if (await sendStarter(r.id, false)) n++;
  return n;
}

/** For the admin: how many would get what. */
export async function mailStats() {
  const s = await one(`select (select count(*)::int from users where email_ok) as optin, (select count(*)::int from users where email_unsub) as unsub,
    (select count(*)::int from (${STARTERS} and u.email_ok) x) as starters, (select count(*)::int from (${STARTERS} and not u.email_ok) x) as askable,
    (select count(*)::int from email_log where kind='starter') as sent_starter, (select count(*)::int from email_log where kind='ask') as sent_ask`);
  return { ready: mailReady(), ...s };
}

/** The admin's one-time question to people who connected Yoto, made no card and didn't agree to emails yet. */
export async function askRound(limit = 60) {
  if (!mailReady()) throw new Error("שליחת מיילים עוד לא מוגדרת (SMTP_URL)");
  if ((await import("./env")).IS_STAGING) throw new Error("מאתר הבדיקות לא שולחים מיילים למשתמשים (רק מייל בדיקה אליך)");
  let n = 0;
  for (const r of await q(`${STARTERS} and not u.email_ok limit $1`, [limit])) if (await sendStarter(r.id, true)) n++;
  return n;
}

/** A test email to oneself, to see how it looks. */
export async function sendTest(userId: string) {
  if (!mailReady()) throw new Error("שליחת מיילים עוד לא מוגדרת (SMTP_URL)");
  const u: any = await one("select id, name, email, lang from users where id=$1", [userId]);
  const lang: "he" | "en" = u.lang === "en" ? "en" : "he";
  const unsubUrl = await mailLink(u.id, "unsub");
  const { html, text } = render(lang, {
    hello: `היי ${String(u.name || "").split(/\s+/)[0]},`, intro: "זה מייל בדיקה: כך ייראה מייל ה\"כרטיס הראשון\" (כאן עם השאלה החד-פעמית).",
    cards: await picksFor(lang), cta: ["או יוצרים כרטיס מפודקאסט שאתם אוהבים", `${base()}/new?from=mail`],
    ask: "אפשר לשלוח לכם מדי פעם מייל קצר כזה? רק תזכורת או עדכון חשוב, בלי ניוזלטר ובלי עדכונים קבועים.", unsub: "מייל בדיקה.",
  }, unsubUrl, await mailLink(u.id, "optin"));
  await send(u, "בדיקה: הכרטיס הראשון שלכם מחכה 🎧", html, text, unsubUrl);
}
