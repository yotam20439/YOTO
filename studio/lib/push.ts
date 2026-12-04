import { q, one } from "./db";

/**
 * Notifications to the phone or computer (Web Push). Users opt in on the site; nothing is sent otherwise.
 * VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY are the site's push keys; a missing key makes every send a no-op.
 */
export type Note = { title: string; body: string; url?: string; tag?: string };
export const pushReady = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

async function lib() {
  const m: any = await import("web-push");
  const wp = m.default || m;
  const contact = process.env.CONTACT_EMAIL || (process.env.ADMIN_EMAILS || "").split(/[,\s]+/)[0] || "admin@example.com";
  wp.setVapidDetails(`mailto:${contact}`, process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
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
export async function notify(userId: string, n: Note) {
  if (!pushReady()) return 0;
  let sent = 0;
  try {
    const subs = await q("select endpoint, keys from push_subs where user_id=$1", [userId]);
    if (!subs.length) return 0;
    const wp = await lib();
    const payload = JSON.stringify({ ...n, url: n.url || "/home" });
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

/** To the site's owner(s): someone's card didn't work. */
export async function notifyAdmins(n: Note) {
  const emails = (process.env.ADMIN_EMAILS || "").toLowerCase().split(/[,\s]+/).filter(Boolean);
  if (!emails.length) return;
  for (const u of await q("select id from users where lower(email) = any($1)", [emails])) await notify(u.id, n);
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
