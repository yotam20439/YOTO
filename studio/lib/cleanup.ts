import { q, one } from "./db";
import { r2Ready, r2List, r2Copy, r2Del, r2Put } from "./r2";

/**
 * Daily clean-up of files people uploaded that no card will ever use (Yotam's rules, Dec 2026).
 *
 * 1. An uploaded file (u/…) that no track points to, two days after it was written: the upload was never
 *    turned into a card (the page was closed before "create", or the card was made without it).
 * 2. A draft (a job still at "choose tracks", status 'review') that nobody opened or changed for 14 days:
 *    the draft is deleted with its uploaded files. Three days before, the owner gets a push (if they turned
 *    notifications on), and the draft page itself says that unopened drafts are deleted.
 *
 * Never touched: finished cards (their uploads were already removed once Yoto had its own copy, and the cards
 * play from Yoto), the library's copies (library/), the studio (studio/), recordings (inv/) and backups.
 * Nothing is deleted right away: files move to trash/<day>/ and stay there 7 days, with a copy of each
 * deleted draft's rows (trash/<day>/drafts/<job>.json), and only then are they removed for good.
 * Off with CLEANUP_OFF=1.
 */
const DAY = 86400_000;
const ORPHAN_AFTER = 2 * DAY;
const DRAFT_DAYS = 14;
const WARN_DAYS = 3;
const TRASH_DAYS = 7;
const MAX_FILES = 300;

const today = () => new Date().toISOString().slice(0, 10);

async function toTrash(key: string) {
  await r2Copy(key, `trash/${today()}/${key}`);
  await r2Del(key);
}

export async function cleanupRound() {
  if (process.env.CLEANUP_OFF === "1" || !r2Ready()) return;
  const gate = await one(`insert into kv(k,v) values('cleanup_round',$1) on conflict (k) do update set v=$1 where kv.v < $2 returning v`, [Date.now(), Date.now() - 20 * 3600_000]);
  if (!gate) return;
  const log: string[] = [];

  // 2. abandoned drafts (first, so their files are counted here and not as orphans)
  // a warning stops counting once the draft was opened again (or finished)
  await q(`delete from kv where k like 'draft_warn_%' and not exists (select 1 from jobs j where 'draft_warn_' || j.id = kv.k
      and j.status='review' and j.updated_at < now() - make_interval(days => $1))`, [DRAFT_DAYS - WARN_DAYS]);
  const warn = await q(`select j.id, j.user_id, j.title from jobs j where j.status='review'
      and j.updated_at < now() - make_interval(days => $1)
      and not exists (select 1 from kv where k = 'draft_warn_' || j.id)`, [DRAFT_DAYS - WARN_DAYS]);
  if (warn.length) {
    const { notify } = await import("./push");
    for (const j of warn) {
      await notify(j.user_id, { title: "טיוטה שתימחק בעוד 3 ימים", body: `${j.title ? `"${j.title}": ` : ""}הטיוטה לא נפתחה הרבה זמן. פותחים אותה כדי לשמור אותה.`, url: `/jobs/${j.id}`, tag: `draft-${j.id}` }).catch(() => {});
      await q("insert into kv(k,v) values($1,$2) on conflict (k) do nothing", ["draft_warn_" + j.id, Date.now()]);
    }
    log.push(`${warn.length} drafts warned`);
  }
  // deleted only once the owner had their three days' warning (drafts that were already old when this began get it too)
  const old = await q(`select j.* from jobs j where j.status='review' and j.updated_at < now() - make_interval(days => $1)
      and exists (select 1 from kv where k = 'draft_warn_' || j.id and v < $2)
      and not exists (select 1 from cards c where c.job_id=j.id and (c.status='done' or c.yoto_card_id is not null)) order by j.updated_at limit 50`, [DRAFT_DAYS, Date.now() - WARN_DAYS * DAY + 3600_000]);
  let draftFiles = 0, draftBytes = 0;
  for (const j of old) {
    const items = await q("select * from items where job_id=$1", [j.id]);
    const sources = await q("select id, job_id, url, kind, status, label, error, created_at from sources where job_id=$1", [j.id]);
    await r2Put(`trash/${today()}/drafts/${j.id}.json`, Buffer.from(JSON.stringify({ job: j, sources, items })), "application/json");
    for (const it of items) {
      const key = String(it.url).startsWith("blob:u/") ? String(it.url).slice(5) : "";
      if (!key) continue;
      try { await toTrash(key); draftFiles++; draftBytes += Number(it.bytes) || 0; }
      catch (e: any) { if (!/404/.test(String(e?.message))) throw e; }
    }
    await q("delete from jobs where id=$1 and status='review'", [j.id]);
    await q("delete from kv where k=$1", ["draft_warn_" + j.id]);
  }
  if (old.length) log.push(`${old.length} drafts removed, ${draftFiles} files (${(draftBytes / 1048576).toFixed(1)}MB) to trash`);

  // 1. uploads that no track points to
  const used = new Set((await q("select url from items where url like 'blob:u/%'")).map((r) => String(r.url).slice(5)));
  let n = 0, bytes = 0;
  for (const f of await r2List("u/")) {
    if (n >= MAX_FILES) break;
    if (used.has(f.key) || !f.modified || Date.now() - f.modified < ORPHAN_AFTER) continue;
    await toTrash(f.key);
    n++; bytes += f.size;
  }
  if (n) log.push(`${n} unused uploads (${(bytes / 1048576).toFixed(1)}MB) to trash`);

  // the trash itself: folders older than 7 days go for good
  const cutoff = new Date(Date.now() - TRASH_DAYS * DAY).toISOString().slice(0, 10);
  let gone = 0;
  for (const f of await r2List("trash/")) {
    const day = f.key.split("/")[1] || "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && day < cutoff) { await r2Del(f.key); gone++; }
  }
  if (gone) log.push(`${gone} trash files removed for good`);
  console.log(`cleanup: ${log.join("; ") || "nothing to do"}`);
}
