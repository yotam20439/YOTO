import { IS_STAGING } from "./env";
import { EMOJI_ICON } from "@/components/Ico";
import { q, one } from "./db";

/**
 * Notifications to the phone or computer (Web Push). Users opt in on the site; nothing is sent otherwise.
 * VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY are the site's push keys; a missing key makes every send a no-op.
 */
export type Note = { title: string; body: string; url?: string; tag?: string };
export const pushReady = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) || !!process.env.RAILWAY_ENVIRONMENT;

/**
 * The push keys: from the environment (Vercel), or, on Railway, a pair the site makes once and keeps in settings
 * ('vapid_railway'), so no secret has to be copied by hand. A new address needs new subscriptions anyway.
 */
let kp: { pub: string; priv: string } | null = null;
export async function vapidKeys(): Promise<{ pub: string; priv: string } | null> {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) return { pub: process.env.VAPID_PUBLIC_KEY, priv: process.env.VAPID_PRIVATE_KEY };
  if (!process.env.RAILWAY_ENVIRONMENT) return null;
  if (kp) return kp;
  let row = await one("select v from settings where k='vapid_railway'").catch(() => null);
  if (!row) {
    const m: any = await import("web-push"); const k = (m.default || m).generateVAPIDKeys();
    await q("insert into settings(k, v, updated_at) values('vapid_railway', $1, $2) on conflict (k) do nothing", [JSON.stringify({ pub: k.publicKey, priv: k.privateKey }), Date.now()]);
    row = await one("select v from settings where k='vapid_railway'");
  }
  kp = row ? JSON.parse(row.v) : null;
  return kp;
}

async function lib() {
  const m: any = await import("web-push");
  const wp = m.default || m;
  const contact = process.env.CONTACT_EMAIL || (process.env.ADMIN_EMAILS || "").split(/[,\s]+/)[0] || "admin@example.com";
  const k = await vapidKeys();
  if (!k) throw new Error("no push keys");
  wp.setVapidDetails(`mailto:${contact}`, k.pub, k.priv);
  return wp;
}

export async function saveSub(userId: string, sub: any, ua = "") {
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) throw new Error("bad subscription");
  const endpoint = String(sub.endpoint).slice(0, 1000);
  await q(`insert into push_subs(endpoint, user_id, keys, ua) values($1,$2,$3,$4)
           on conflict (endpoint) do update set user_id=$2, keys=$3, ua=$4`, [endpoint, userId, JSON.stringify(sub.keys), ua.slice(0, 200)]);
  // the same browser subscribing again (e.g. on the new address) replaces its old subscription, so nobody gets every push twice
  if (ua) await q("delete from push_subs where user_id=$1 and ua=$2 and endpoint<>$3", [userId, ua.slice(0, 200), endpoint]);
}
export async function dropSub(endpoint: string) { await q("delete from push_subs where endpoint=$1", [endpoint]); }
export async function hasSub(userId: string) { return !!(await one("select 1 from push_subs where user_id=$1 limit 1", [userId])); }

/** Sends to every device of a user. Never throws; devices that unsubscribed are forgotten. */
const EMOJI = /(?:\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}\u{1F170}-\u{1F19A}])(?:\uFE0F|\u200D(?:\p{Extended_Pictographic})\uFE0F?)*/gu;
/** Notifications use the site's pixel-art icons, not emoji: the first emoji picks the picture next to the text, and all emoji come out of the text. */
export function pixelize(title: string, body: string) {
  const first = (title.match(EMOJI) || body.match(EMOJI) || [])[0];
  const name = first ? EMOJI_ICON[first] || EMOJI_ICON[first.replace(/\uFE0F/g, "")] : null;
  const clean = (s: string) => s.replace(EMOJI, "").split("\n").map((l) => l.replace(/[ \t]{2,}/g, " ").replace(/[ \t]+([.,!?:)])/g, "$1").trim()).filter(Boolean).join("\n");
  return { title: clean(title) || "Yoto Studio", body: clean(body), icon: name ? `/push/${name}.png` : "/icon-192.png" };
}

export async function notify(userId: string, n: Note) {
  if (IS_STAGING) { console.log("staging: push not sent", userId, n.title); return 0; }
  if (!pushReady()) return 0;
  let sent = 0;
  try {
    const subs = await q("select endpoint, keys from push_subs where user_id=$1", [userId]);
    if (!subs.length) return 0;
    const wp = await lib();
    // English users get the push in English
    const en = (await q("select lang from users where id=$1", [userId]))[0]?.lang === "en";
    const { tr } = en ? await import("./tr") : { tr: (x: string) => x };
    const p = pixelize(tr(n.title), n.body ? tr(n.body) : "");
    const payload = JSON.stringify({ ...n, title: p.title, body: p.body, icon: p.icon, url: n.url || "/home" });
    await Promise.all(subs.map(async (s) => {
      try {
        await wp.sendNotification({ endpoint: s.endpoint, keys: typeof s.keys === "string" ? JSON.parse(s.keys) : s.keys }, payload, { TTL: 24 * 3600, urgency: "normal" });
        sent++;
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) await dropSub(s.endpoint);
        else console.error("push", e?.statusCode || e);
      }
    }));
  } catch (e) { console.error("notify", e); }
  return sent;
}

export async function pushAdmins(n: Note) {
  if (IS_STAGING) return;
  const emails = (process.env.ADMIN_EMAILS || "").toLowerCase().split(/[,\s]+/).filter(Boolean);
  if (!emails.length) return;
  for (const u of await q("select id from users where lower(email) = any($1)", [emails])) await notify(u.id, n);
}

/**
 * Something the site's owner should hear about. It isn't pushed right away: it waits for the next summary,
 * three times a day (Israel time), so the admin's phone isn't buzzing all day. The admin page lists them too.
 */
export async function notifyAdmins(n: Note) {
  await q("insert into admin_notes(title, body, url) values($1,$2,$3)", [n.title.slice(0, 120), (n.body || "").slice(0, 300), n.url || "/admin"]);
}

export const SUMMARY_HOURS = [9, 14, 20];

/** Sends the waiting notes as one summary, once per slot. Runs from site visits and the daily jobs. */
export async function adminSummary(force = false) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit", hour: "numeric", hourCycle: "h23" })
    .formatToParts(new Date()).map((p) => [p.type, p.value]));
  const hour = Number(parts.hour);
  const passed = SUMMARY_HOURS.filter((h) => h <= hour);
  let slot: number;
  if (passed.length) slot = Number(`${parts.year}${parts.month}${parts.day}`) * 100 + passed[passed.length - 1];
  else { const y = new Date(Date.now() - 86400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" }).replace(/-/g, ""); slot = Number(y) * 100 + SUMMARY_HOURS[SUMMARY_HOURS.length - 1]; }
  if (!force) {
    const gate = await one(`insert into kv(k,v) values('admin_summary',$1) on conflict (k) do update set v=$1 where kv.v < $1 returning v`, [slot]);
    if (!gate) return 0;
  }
  const notes = await q("update admin_notes set sent=true where not sent returning title, body, url, at");
  if (!notes.length) return 0;
  const groups = new Map<string, { n: number; body: string }>();
  for (const r of notes.sort((a, b) => +new Date(a.at) - +new Date(b.at))) {
    const g = groups.get(r.title);
    if (g) { g.n++; g.body = r.body; } else groups.set(r.title, { n: 1, body: r.body });
  }
  const lines = [...groups].map(([t, g]) => g.n > 1 ? `${t} ×${g.n}` : `${t}: ${g.body || ""}`.slice(0, 110));
  const body = lines.slice(0, 6).join("\n") + (lines.length > 6 ? `\nועוד ${lines.length - 6}…` : "");
  await pushAdmins({ title: `📋 סיכום אדמין · ${notes.length} ${notes.length === 1 ? "עדכון" : "עדכונים"}`, body, url: "/admin#notes", tag: "admin-summary" });
  return notes.length;
}

/** Tell the admin once per job that it went wrong, with who and why. */
export async function alertTrouble(jobId: string, what: string) {
  const j = await one("update jobs set alerted=true where id=$1 and not coalesce(alerted,false) returning user_id, title", [jobId]);
  if (!j) return;
  const u = await one("select name, email from users where id=$1", [j.user_id]);
  const admins = (process.env.ADMIN_EMAILS || "").toLowerCase().split(/[,\s]+/);
  if (u && admins.includes(String(u.email).toLowerCase())) return; // your own tests
  await notifyAdmins({ title: `😕 ${u?.name || "מישהו"} נתקע/ה`, body: `${j.title || "כרטיס"}: ${what}`.slice(0, 180), url: "/admin", tag: `trouble-${jobId}` });
}
