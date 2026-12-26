import { SignJWT, jwtVerify } from "jose";
import { q, one } from "./db";
import { siteUrl } from "./site";
import { sessionSecret } from "./secret";

/**
 * Email, kept to a minimum: only to people who agreed (users.email_ok). Nobody is emailed to ask: people who signed up
 * before the option existed are asked once on the site (users.email_asked), in a small window.
 * No newsletter and no regular updates: everything happens on the site and in the app.
 * Every email carries a one-click link to stop (users.email_unsub: never write again, not even to ask).
 * Sending: through Resend's HTTPS API when RESEND_API_KEY is set (Railway's Hobby plan blocks outbound SMTP), from
 * RESEND_FROM (default "Myostudio <hello@myostudio.net>", on the domain verified in Resend), replies to MAIL_REPLY_TO
 * (default send.studyo@gmail.com). Otherwise through SMTP (SMTP_URL, e.g. smtps://user:app-password@smtp.gmail.com:465), from EMAIL_FROM.
 */

const key = () => new TextEncoder().encode(`mail:${sessionSecret("dev-secret")}`);
export const mailReady = () => !!(process.env.RESEND_API_KEY || process.env.SMTP_URL);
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
type Mail = { hello: string; intro: string; cta?: [string, string]; cardsIntro?: string; cards?: Card[]; ask?: string; unsub: string; replyOk?: boolean };

/** A short, plain email in the site's colors, right-to-left for Hebrew. */
function render(lang: "he" | "en", m: Mail, unsubUrl: string, optinUrl?: string) {
  const he = lang === "he";
  const dir = he ? "rtl" : "ltr", align = he ? "right" : "left";
  const cards = (m.cards || []).map((c) => `
    <tr><td style="padding:6px 0"><a href="${base()}/c/${c.id}?from=mail" style="display:block;text-decoration:none;color:#2a2140;border:2px solid #e9dcbc;border-radius:16px;background:#fff;padding:10px 12px">
      <table role="presentation" style="width:100%;border-collapse:collapse" dir="${dir}"><tr>
        <td style="width:64px"><img src="${base()}/api/img/library/${c.id}" width="46" height="73" alt="" style="border-radius:8px;display:block"></td>
        <td style="text-align:${align};font:600 16px Arial,sans-serif">${esc(c.title)}<br><span style="font-weight:400;font-size:13px;color:#6b6080">${c.tracks ? (he ? (c.tracks === 1 ? "רצועה אחת · " : `${c.tracks} רצועות · `) : (c.tracks === 1 ? "1 track · " : `${c.tracks} tracks · `)) : ""}${he ? "הוספה בלחיצה" : "add in one tap"}</span></td>
      </tr></table></a></td></tr>`).join("");
  const btn = (href: string, label: string, pink = true) => `<a href="${href}" style="display:inline-block;background:${pink ? "#ff5c8a" : "#fff"};color:${pink ? "#fff" : "#2a2140"};border:3px solid #2a2140;border-radius:99px;padding:10px 22px;font:700 16px Arial,sans-serif;text-decoration:none">${esc(label)}</a>`;
  const html = `<!DOCTYPE html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"></head><body style="margin:0;background:#fff8e6;padding:18px 10px">
  <table role="presentation" dir="${dir}" style="max-width:540px;margin:0 auto;border-collapse:collapse;background:#fff3d6;border-radius:22px;overflow:hidden">
    <tr><td style="height:10px;line-height:10px;font-size:0;background:linear-gradient(90deg,#ee6a8d 20%,#f6d35b 20% 40%,#7cc7e8 40% 60%,#7ddba0 60% 80%,#9a6ee0 80%)">&nbsp;</td></tr>
    <tr><td style="padding:22px 22px 24px;text-align:${align};font:16px/1.6 Arial,sans-serif;color:#2a2140">
      <table role="presentation" dir="${dir}" style="border-collapse:collapse;margin:0 auto 18px"><tr>
        <td style="padding-${he ? "left" : "right"}:10px"><img src="${base()}/icon-192.png" width="44" height="44" alt="" style="display:block;border-radius:12px"></td>
        <td dir="ltr" style="font:800 22px Arial,sans-serif;color:#2a2140;white-space:nowrap">Yoto <span style="color:#ff5c8a">Studio</span></td>
      </tr></table>
      <p style="margin:0 0 10px;font-weight:700;font-size:18px">${esc(m.hello)}</p>
      <p style="margin:0 0 16px">${esc(m.intro).replace(/\n/g, "<br>")}</p>
      ${m.cta ? `<p style="margin:0 0 20px;text-align:center">${btn(m.cta[1], m.cta[0])}</p>` : ""}
      ${m.cardsIntro ? `<p style="margin:0 0 8px">${esc(m.cardsIntro)}</p>` : ""}
      ${cards ? `<table role="presentation" style="width:100%;border-collapse:collapse">${cards}</table>` : ""}
      ${m.ask && optinUrl ? `<div style="margin:18px 0 0;padding:12px 14px;background:#fff;border:2px dashed #2a2140;border-radius:14px">${esc(m.ask)}<p style="margin:10px 0 0">${btn(optinUrl, he ? "כן, אפשר" : "Yes, that's fine", false)}</p></div>` : ""}
      <p style="margin:22px 0 0;font-size:12px;line-height:1.5;color:#6b6080">${esc(m.unsub)} ${m.replyOk ? "" : he ? "זהו מייל אוטומטי, אין צורך להשיב עליו." : "This is an automatic email, no need to reply."} <a href="${unsubUrl}" style="color:#6b6080">${he ? "להסרה מקבלת מיילים" : "Stop these emails"}</a></p>
    </td></tr></table></body></html>`;
  const text = [m.hello, m.intro, m.cta ? `${m.cta[0]}: ${m.cta[1]}` : "", m.cardsIntro || "", ...(m.cards || []).map((c) => `• ${c.title}: ${base()}/c/${c.id}?from=mail`),
    m.ask && optinUrl ? `${m.ask} ${optinUrl}` : "", `${m.unsub} ${unsubUrl}`].filter(Boolean).join("\n\n");
  return { html, text };
}

async function send(u: any, subject: string, html: string, text: string, unsubUrl: string) {
  const headers = { "List-Unsubscribe": `<${unsubUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
  if (process.env.RESEND_API_KEY) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || "Myostudio <hello@myostudio.net>",
        reply_to: process.env.MAIL_REPLY_TO || "send.studyo@gmail.com",
        to: [u.email], subject, html, text, headers,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) throw new Error(`resend ${r.status}: ${(await r.text()).slice(0, 300)}`);
    return;
  }
  const t = await smtp();
  await t.sendMail({
    from: process.env.EMAIL_FROM || `Myostudio <${(process.env.SMTP_URL || "").match(/\/\/([^:]+)/)?.[1]?.replace("%40", "@") || "no-reply@example.com"}>`,
    to: u.email, subject, html, text, headers,
  });
}

/** A few ready cards someone can start with: liked and added, in their language. */
async function picksFor(lang: "he" | "en", n = 3): Promise<Card[]> {
  const rows = await q(`select id, title, tracks, preview from library where not hidden order by pick desc, likes desc, adds desc limit 40`);
  const heb = (s: string) => /[֐-׿]/.test(s);
  const len = (v: any) => { try { return (typeof v === "string" ? JSON.parse(v) : v || []).length; } catch { return 0; } };
  return rows.filter((r) => (lang === "he") === heb(r.title)).slice(0, n).map((r) => ({ id: r.id, title: r.title, tracks: len(r.tracks) || len(r.preview) }));
}

/** The "first card" email: a welcome, one clear next step, and a few ready cards. */
async function starterMail(u: any) {
  const lang: "he" | "en" = u.lang === "en" ? "en" : "he";
  const he = lang === "he";
  const first = String(u.name || "").split(/\s+/)[0];
  const m: Mail = he ? {
    hello: `🎉 היי ${first}, ברוכים הבאים לאפליקציית Myostudio`,
    intro: "נרשמתם וחיברתם את ה-Yoto, ועכשיו אתם במרחק קליק אחד מכרטיס שיצרתם בעצמכם. בלי להוריד קבצים ובלי לעצב: מדביקים קישור לפודקאסט, לשיר או לסיפור שהילדים אוהבים, ואנחנו דואגים לכל השאר: אייקון לכל רצועה, כריכה צבעונית, ופרקים חדשים שנכנסים לכרטיס לבד. הכל בחינם, והכרטיס בנגן תוך כמה דקות.",
    cta: ["ליצור את הכרטיס הראשון שלי", `${base()}/new?from=mail`],
    cardsIntro: "רוצים להתחיל עוד יותר מהר? הנה כרטיסים מוכנים שהורים אחרים כבר הכינו. לוחצים, והם בנגן תוך דקה:",
    cards: await picksFor(lang),
    unsub: "קיבלתם את המייל כי הסכמתם לשמוע מאיתנו מדי פעם. אנחנו מבטיחים לא לשלוח מיילים סתם: רוב העדכונים שלנו נמצאים באתר עצמו.",
  } : {
    hello: `Hi ${first}, welcome to Myostudio! 🎉`,
    intro: "You signed up and connected your Yoto, and now you're one click away from a card you made yourself. No downloading and no designing: paste a link to a podcast, song or story your kids love, and we do the rest: an icon for every track, a colorful cover, and new episodes added to the card by themselves. All free, and the card is on the player in minutes.",
    cta: ["Make my first card", `${base()}/new?from=mail`],
    cardsIntro: "Want to start even faster? Here are ready cards other parents already made. Tap one, and it's on the player in a minute:",
    cards: await picksFor(lang),
    unsub: "You got this email because you agreed to hear from us now and then. We promise not to send emails for nothing: most of our updates are on the site itself.",
  };
  return { lang, m, subject: he ? "ברוכים הבאים ל-Myostudio: הכרטיס הראשון שלכם במרחק קליק 🎧" : "Welcome to Myostudio: your first card is one click away 🎧" };
}

/** Someone who agreed to emails, connected Yoto a day ago or more and hasn't made a card yet. */
export async function sendStarter(userId: string) {
  const u = await one("select id, name, email, lang, email_ok, email_unsub, blocked from users where id=$1", [userId]);
  if (!u || u.blocked || u.email_unsub || !u.email_ok) return false;
  if (!(await one("insert into email_log(user_id, kind, ts) values($1,'starter',$2) on conflict do nothing returning ts", [u.id, Date.now()]))) return false;
  const { lang, m, subject } = await starterMail(u);
  const unsubUrl = await mailLink(u.id, "unsub");
  const { html, text } = render(lang, m, unsubUrl);
  try {
    await send(u, subject, html, text, unsubUrl);
    await (await import("./track")).track("email_sent", { userId: u.id, meta: { kind: "starter" } });
    return true;
  } catch (e) {
    console.error("mail send", e);
    await q("delete from email_log where user_id=$1 and kind='starter'", [u.id]);
    return false;
  }
}

/** People who connected Yoto at least a day ago and have no card (made here or added from the library). */
const STARTERS = `select u.id from users u
  where not u.blocked and not u.email_unsub
    and exists (select 1 from yoto_tokens t where t.user_id=u.id)
    and u.created_at < now() - interval '1 day'
    and not exists (select 1 from cards c where c.user_id=u.id)
    and not exists (select 1 from email_log l where l.user_id=u.id and l.kind='starter')`;

/** The daily round (from the evening cron): the starter email to those who agreed. */
export async function starterRound() {
  // the test site's copy of the data holds real people's emails: nothing goes out from there
  if (!mailReady() || (await import("./env")).IS_STAGING) return 0;
  let n = 0;
  for (const r of await q(`${STARTERS} and u.email_ok limit 40`)) if (await sendStarter(r.id)) n++;
  return n;
}

/** For the admin: how many agreed, and how the "first card" email is doing. */
export async function mailStats() {
  const s = await one(`select (select count(*)::int from users where email_ok) as optin, (select count(*)::int from users where email_unsub) as unsub,
    (select count(*)::int from users where email_asked is null and not email_ok and not email_unsub) as unasked,
    (select count(*)::int from (${STARTERS} and u.email_ok) x) as starters, (select count(*)::int from email_log where kind='starter') as sent_starter`);
  return { ready: mailReady(), ...s };
}

/** The on-site question, answered once: yes (agree to emails) or no (never ask again). */
export async function answerAsk(userId: string, yes: boolean) {
  await q("update users set email_asked=$2 where id=$1", [userId, Date.now()]);
  if (yes) await setEmailOk(userId, true, "site-question");
  else await (await import("./track")).track("email_declined", { userId });
}
/** Should this person see the question? Only someone who hasn't chosen anything yet (and isn't brand new: new sign-ups chose at sign-up). */
export async function shouldAsk(userId: string) {
  return !!(await one("select 1 from users where id=$1 and email_asked is null and not email_ok and not email_unsub and email_ok_at is null", [userId]));
}

/**
 * An invitation to try the kids' radio, sent when the admin invites someone (lib/radio-test invite).
 * Only to people who agreed to emails and never asked to stop; everyone else sees the invitation on the site only.
 * Returns whether it went out.
 */
export async function sendRadioInvite(userId: string, invite: string): Promise<boolean> {
  if (!mailReady()) return false;
  const u = await one("select id, name, email, email_ok, email_unsub, blocked from users where id=$1", [userId]);
  if (!u?.email || u.blocked || u.email_unsub || !u.email_ok) return false;
  const first = String(u.name || "").split(/\s+/)[0];
  const unsubUrl = await mailLink(u.id, "unsub");
  const { html, text } = render("he", {
    hello: `היי ${first},`,
    intro: invite,
    cta: ["לנסות את הרדיו", `${base()}/radio?from=mail`],
    unsub: "קיבלתם את המייל כי הסכמתם לשמוע מאיתנו מדי פעם. אפשר גם פשוט להשיב למייל הזה ולספר מה דעתכם.",
    replyOk: true,
  }, unsubUrl);
  try {
    await send(u, "🎵 רוצים לנסות את הרדיו לילדים?", html, text, unsubUrl);
    await q("insert into email_log(user_id, kind, ts) values($1,'radio',$2) on conflict (user_id, kind) do update set ts=excluded.ts", [u.id, Date.now()]);
    await (await import("./track")).track("email_sent", { userId: u.id, meta: { kind: "radio" } });
    return true;
  } catch (e) { console.error("radio invite mail", e); return false; }
}

/** A test email to oneself: exactly the "first card" email, marked as a test in the subject. */
export async function sendTest(userId: string) {
  if (!mailReady()) throw new Error("שליחת מיילים עוד לא מוגדרת (RESEND_API_KEY או SMTP_URL)");
  const u: any = await one("select id, name, email, lang from users where id=$1", [userId]);
  const { lang, m, subject } = await starterMail(u);
  const unsubUrl = await mailLink(u.id, "unsub");
  const { html, text } = render(lang, m, unsubUrl);
  await send(u, `[בדיקה] ${subject}`, html, text, unsubUrl);
}

/**
 * "Forgot password": the reset link goes straight to the account's own address (the person asked for it).
 * The link works for 48 hours and only once (lib/auth makeResetLink). Returns whether it was sent.
 */
export async function sendReset(userId: string): Promise<boolean> {
  if (!mailReady() || (await import("./env")).IS_STAGING) return false;
  const u = await one("select id, name, email, lang from users where id=$1 and not blocked", [userId]);
  if (!u?.email) return false;
  const { makeResetLink } = await import("./auth");
  const link = `${base()}/reset/link/${await makeResetLink(u.id)}`;
  const he = u.lang !== "en";
  const name = String(u.name || "").trim();
  const m: Mail = he ? {
    hello: name ? `שלום ${name},` : "שלום,",
    intro: "ביקשתם לאפס את הסיסמה שלכם ב-Myostudio. לוחצים על הכפתור ובוחרים סיסמה חדשה. הקישור פעיל 48 שעות, לשימוש אחד. אם לא ביקשתם, אפשר פשוט להתעלם מהמייל הזה.",
    cta: ["לבחירת סיסמה חדשה", link],
    unsub: "קיבלתם את המייל כי ביקשתם לאפס סיסמה באתר.",
  } : {
    hello: name ? `Hi ${name},` : "Hi,",
    intro: "You asked to reset your Myostudio password. Tap the button and choose a new one. The link works for 48 hours, once. If you didn't ask for this, just ignore this email.",
    cta: ["Choose a new password", link],
    unsub: "You got this email because you asked to reset your password on the site.",
  };
  const unsubUrl = await mailLink(u.id, "unsub");
  const { html, text } = render(he ? "he" : "en", m, unsubUrl);
  await send(u, he ? "איפוס סיסמה ל-Myostudio" : "Reset your Myostudio password", html, text, unsubUrl);
  return true;
}

/**
 * A reset that didn't work out: 2 hours after a reset email went out, if the person still hasn't chosen a new password
 * or signed in (with the password, through Yoto, or anywhere on the site), one more email with a fresh link and what
 * else to try, and the admin is told. Once per request; requests older than 2 days are left alone. Run by the watch.
 */
export async function runResetFollowups() {
  if (!mailReady() || (await import("./env")).IS_STAGING) return;
  // help emails the admin asked for by hand (settings 'reset_help_queue': a JSON list of user ids), e.g. for an older request
  const queued = await one("delete from settings where k='reset_help_queue' returning v").catch(() => null);
  for (const id of queued?.v ? (JSON.parse(queued.v) as string[]).slice(0, 10) : []) {
    const sent = await sendResetHelp(String(id)).catch((e) => { console.error("reset help", e); return false; });
    await (await import("./track")).track("password_help_followup", { userId: String(id), meta: { sent, byAdmin: true }, visitor: null });
  }
  const due = await q(`select e.id, e.user_id, e.ts from events e
    where e.type='password_help' and (e.meta->>'mailed')::boolean and e.ts < now() - interval '2 hours' and e.ts > now() - interval '2 days'
      and not exists (select 1 from events x where x.user_id=e.user_id and x.ts > e.ts
        and (x.type in ('password_reset','login','password_recover','signup','password_help') or (x.type='pageview')))
      and not exists (select 1 from kv where k = 'resetfollow_' || e.id)
    order by e.ts limit 10`);
  for (const r of due) {
    if (!(await one(`insert into kv(k,v) values($1,$2) on conflict (k) do nothing returning v`, [`resetfollow_${r.id}`, Date.now()]))) continue;
    const sent = await sendResetHelp(r.user_id).catch((e) => { console.error("reset followup", e); return false; });
    await (await import("./track")).track("password_help_followup", { userId: r.user_id, meta: { sent }, visitor: null });
    const u = await one("select name, email from users where id=$1", [r.user_id]);
    if (u) await (await import("./push")).notifyAdmins({ title: "🔑 איפוס סיסמה שלא הושלם",
      body: sent ? `${u.name} (${u.email}) לא בחר/ה סיסמה חדשה תוך שעתיים, אז נשלח אליו/ה מייל נוסף עם קישור חדש ועצות.` : `${u.name} (${u.email}) לא בחר/ה סיסמה חדשה תוך שעתיים, והמייל הנוסף לא נשלח. כדאי לפנות אליו/ה.`,
      url: `/admin/users/${r.user_id}`, tag: `resetfollow-${r.user_id}` }).catch(() => {});
  }
}

/** The second email of a reset that didn't work out: a fresh link, where else the first one may be, and how to get help. */
async function sendResetHelp(userId: string): Promise<boolean> {
  const u = await one("select id, name, email, lang, email_unsub from users where id=$1 and not blocked", [userId]);
  if (!u?.email || u.email_unsub) return false;
  const yoto = !!(await one("select 1 from yoto_tokens where user_id=$1 and yoto_sub is not null", [u.id]).catch(() => null));
  const { makeResetLink } = await import("./auth");
  const link = `${base()}/reset/link/${await makeResetLink(u.id)}`;
  const he = u.lang !== "en";
  const name = String(u.name || "").trim();
  const m: Mail = he ? {
    hello: name ? `שלום ${name},` : "שלום,",
    intro: [
      "ראינו שביקשתם לאפס סיסמה ב-Myostudio, אבל עוד לא נבחרה סיסמה חדשה. אולי משהו לא עבד, אז הנה עוד ניסיון:",
      "• הכפתור כאן למטה הוא קישור חדש, פעיל 48 שעות ולשימוש אחד. הקישור הקודם כבר לא חשוב.",
      "• כדאי לפתוח אותו בדפדפן הרגיל של הטלפון או המחשב (Chrome או Safari), ולא מתוך אפליקציית המייל.",
      "• בסיסמה החדשה צריך לפחות 8 תווים.",
      yoto ? "• דרך נוספת: במסך הכניסה לוחצים \"שכחתי סיסמה\" ואז \"כניסה עם חשבון ה-Yoto\". נכנסים לחשבון ה-Yoto ובוחרים סיסמה חדשה, בלי מייל בכלל." : "",
      "ועדיין לא מסתדר? פשוט השיבו למייל הזה וספרו מה קורה, ונעזור לכם להיכנס.",
    ].filter(Boolean).join("\n"),
    cta: ["לבחירת סיסמה חדשה", link],
    unsub: "קיבלתם את המייל כי ביקשתם לאפס סיסמה באתר. זה המייל האחרון בעניין.", replyOk: true,
  } : {
    hello: name ? `Hi ${name},` : "Hi,",
    intro: [
      "You asked to reset your Myostudio password, but no new password has been chosen yet. In case something went wrong, here's another try:",
      "• The button below is a fresh link. It works for 48 hours, once; the earlier link doesn't matter anymore.",
      "• Open it in your regular browser (Chrome or Safari), not inside the email app.",
      "• The new password needs at least 8 characters.",
      yoto ? "• Another way: on the sign-in screen tap \"Forgot password\", then \"Sign in with Yoto\", sign in to Yoto and choose a new password, no email needed." : "",
      "Still stuck? Just reply to this email and tell us what happens, and we'll help you get in.",
    ].filter(Boolean).join("\n"),
    cta: ["Choose a new password", link],
    unsub: "You got this email because you asked to reset your password on the site. This is the last email about it.", replyOk: true,
  };
  const unsubUrl = await mailLink(u.id, "unsub");
  const { html, text } = render(he ? "he" : "en", m, unsubUrl);
  await send(u, he ? "עדיין לא הצלחתם להיכנס? הנה עזרה" : "Still can't get in? Here's some help", html, text.replace(/<br>/g, "\n"), unsubUrl);
  return true;
}

/** Reset emails the admin queued (settings 'reset_mail_queue': a JSON list of user ids), sent by the background watch. */
export async function runResetQueue() {
  const row = await one("delete from settings where k='reset_mail_queue' returning v").catch(() => null);
  if (!row?.v) return;
  const log: string[] = [];
  for (const id of (JSON.parse(row.v) as string[]).slice(0, 20)) {
    try { log.push(`${id}: ${(await sendReset(String(id))) ? "sent" : "not sent"}`); }
    catch (e: any) { log.push(`${id}: ${String(e?.message || e).slice(0, 200)}`); }
  }
  await q("insert into settings(k,v,updated_at) values('reset_mail_result',$1,$2) on conflict (k) do update set v=$1, updated_at=$2", [log.join("\n"), Date.now()]);
}
