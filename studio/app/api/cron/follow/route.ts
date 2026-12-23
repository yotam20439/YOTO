import { after } from "next/server";
import { json, fail } from "@/lib/http";
import { dueCards, checkCard } from "@/lib/follow";
import { internalSecret } from "@/lib/auth";
import { kick } from "@/lib/kick";
import { track } from "@/lib/track";
import { q } from "@/lib/db";
import { alertTrouble } from "@/lib/push";

export const maxDuration = 300;

/** Daily (Vercel Cron): new episodes for every card that follows a podcast. */
export async function GET(req: Request) {
  const { measure, flushCpu } = await import("@/lib/cpu");
  try { return await measure("daily", () => daily(req)); }
  finally { await flushCpu().catch(() => {}); }
}

async function daily(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const ok = (process.env.CRON_SECRET && auth === `Bearer ${process.env.CRON_SECRET}`) || req.headers.get("x-internal") === internalSecret();
  if (!ok) return fail("forbidden", 403);
  try { return await run(req); }
  catch (e: any) {
    console.error("cron", e);
    const { notifyAdmins } = await import("@/lib/push");
    await notifyAdmins({ title: "⏰ המשימה היומית נכשלה", body: String(e?.message || e).slice(0, 180), url: "/admin", tag: "cron" });
    return fail("cron failed", 500);
  }
}

async function run(req: Request) {
  const origin = new URL(req.url).origin;
  await (await import("@/lib/push")).adminSummary().catch((e) => console.error("admin summary", e));
  await q("insert into kv(k,v) values('cron_ok',$1) on conflict (k) do update set v=$1", [Date.now()]);
  // keeping data only as long as the privacy page says
  await q("delete from events where type in ('login_fail','login_fail_ip','signup_ip','reset_ip','creator_ip') and ts < now() - interval '30 days'").catch(() => {});
  await q("delete from presence where ts < now() - interval '7 days'").catch(() => {});
  await q("delete from events where ts < now() - interval '24 months'").catch(() => {});
  await q("delete from sessions where last_seen < now() - interval '24 months'").catch(() => {});
  await q("delete from admin_notes where sent and at < now() - interval '30 days'").catch(() => {});
  const t0 = Date.now();
  let checked = 0, added = 0;
  for (const c of await dueCards()) {
    if (Date.now() - t0 > 200_000) break;
    try {
      const n = await checkCard(c.id);
      checked++; added += n;
      if (n) kick(origin, c.job_id);
    } catch (e) { console.error("follow check", c.id, e); }
  }
  // podcasts whose creators are on the site: their library card gets the new episodes
  added += await (await import("@/lib/partners")).refreshPartners().catch((e) => { console.error("partners refresh", e); return 0; });
  // creations stuck for over two hours: let the admin know (once per job)
  for (const j of await q("select id from jobs where status in ('resolving','processing') and updated_at < now() - interval '2 hours' and not coalesce(alerted,false) limit 20"))
    await alertTrouble(j.id, "היצירה נתקעה כבר יותר משעתיים");
  await (await import("@/lib/studio")).publishDue(origin).catch((e) => console.error("publish due", e));
  // recordings nobody used, old recording links, and a fresh encrypted copy of the database
  await (await import("@/lib/invites")).cleanupInvites().catch((e) => console.error("invites cleanup", e));
  // the daily copyright look over every card; new suspects go into the admin summary
  await (await import("@/lib/rights")).scanRights().catch((e) => console.error("rights scan", e));
  await (await import("@/lib/backup")).dailyBackup();
  after(() => track("follow_round", { visitor: null, meta: { checked, added } }));
  return json({ checked, added });
}
