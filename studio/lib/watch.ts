import { q, one } from "./db";

/**
 * Keeping an eye on the site, so the admin hears about trouble before users do:
 * the daily job not running, many tracks failing within an hour, creations stuck, and server errors.
 * Each kind of alert is sent at most once in a while, so a bad hour isn't a flood of notifications.
 */
export async function alertOnce(key: string, everyMin: number, n: { title: string; body: string; url?: string }) {
  const now = Date.now();
  const gate = await one(`insert into kv(k,v) values($1,$2) on conflict (k) do update set v=$2 where kv.v < $3 returning v`, [`alert_${key}`.slice(0, 80), now, now - everyMin * 60_000]);
  if (!gate) return false;
  const { notifyAdmins } = await import("./push");
  await notifyAdmins({ ...n, url: n.url || "/admin", tag: `alert-${key}` });
  return true;
}

const admins = () => (process.env.ADMIN_EMAILS || "").toLowerCase().split(/[,\s]+/).filter(Boolean);

/** Runs from site visits, at most every 10 minutes for the whole site. */
export async function watch() {
  const { measure, flushCpu } = await import("./cpu");
  try { return await measure("background", () => watchRound()); }
  finally { await flushCpu().catch(() => {}); }
}
async function watchRound() {
  if ((await import("./env")).IS_STAGING) return; // the test site leaves background work to the live site
  const now = Date.now();
  const gate = await one(`insert into kv(k,v) values('watch',$1) on conflict (k) do update set v=$1 where kv.v < $2 returning v`, [now, now - 10 * 60_000]);
  if (!gate) return;
  // once: the feed-only library cards are checked again, to get their episode list and a cover with pictures
  if (await one(`insert into kv(k,v) values('relinks_preview',$1) on conflict (k) do nothing returning v`, [now]))
  { await q("update library set links_checked=0 where not hidden and tracks is null and links is not null and preview is null").catch(() => {});
    await (await import("./library")).checkNextLinks(90_000).catch((e) => console.error("relinks", e)); }
  // once: sessions for the past few weeks, from the page views already recorded (lib/sessions.ts)
  if (await one(`insert into kv(k,v) values('sessions_backfill',$1) on conflict (k) do nothing returning v`, [now]))
    await (await import("./sessions")).backfillSessions().then((n) => console.log("sessions backfill", n)).catch((e) => console.error("sessions backfill", e));
  // the move to Railway: Yoto tokens get their copy for the new server (only while SESSION_SECRET_NEXT is set)
  await (await import("./yoto")).sealNextPass().then((n) => { if (n) console.log("seal next", n); }).catch((e) => console.error("seal next", e));
  // once, asked by the admin (23 Dec): cards made from the Mishpacha weekly's podcasts come off the library shelf
  if (await one(`insert into kv(k,v) values('hide_mishpacha',$1) on conflict (k) do nothing returning v`, [now])) {
    try {
      const hit = await (await import("./mishpacha")).hideMishpacha();
      console.log("hide mishpacha", JSON.stringify(hit));
      await q("insert into settings(k,v,updated_at) values('hide_mishpacha_list',$1,$2) on conflict (k) do update set v=$1, updated_at=$2", [JSON.stringify(hit), now]).catch(() => {});
      const fresh = hit.filter((h) => !h.was);
      await (await import("./push")).notifyAdmins({ title: "🙈 כרטיסי משפחה פודקאסט הוסתרו", body: hit.length ? `${fresh.length} כרטיסים הוסתרו מהספרייה${hit.length > fresh.length ? ` (ועוד ${hit.length - fresh.length} שכבר היו מוסתרים)` : ""}: ${hit.slice(0, 6).map((h) => h.title).join(", ")}` : "לא נמצאו בספרייה כרטיסים של משפחה פודקאסט.", url: "/library" }).catch(() => {});
    } catch (e) { console.error("hide mishpacha", e); await q("delete from kv where k='hide_mishpacha'").catch(() => {}); }
  }
  // once: a first shelf of English cards for visitors from abroad
  await (await import("./seed-en")).seedEnglishShelf().catch((e) => console.error("seed en", e));
  // once, asked by the admin (17 Dec): the shelf's tidy-up, after a full backup of the shelf
  await (await import("./catalog-fix")).catalogFix().catch((e) => console.error("catalog fix", e));
  // once, asked by the admin: announce the new home page (a card in everyone's stack + a push)
  if (await one(`insert into kv(k,v) values('post_newhome',$1) on conflict (k) do nothing returning v`, [now])) {
    const title = "עמוד בית חדש", body = "מעכשיו כל מה שחדש מחכה לכם כאן: כרטיסים חדשים בספרייה, פרקים חדשים בכרטיסים שלכם ועדכונים ממני. מחליקים הצידה כדי לעבור לקלף הבא.";
    const p = await one("insert into posts(title, body, icon, url) values($1,$2,'sparkle','/home') returning id", [title, body]);
    const { notify } = await import("./push");
    let sent = 0;
    for (const r of await q("select distinct user_id from push_subs")) sent += await notify(r.user_id, { title: `✨ ${title}`, body, url: "/home", tag: `post-${p?.id}` }).catch(() => 0);
    await (await import("./track")).track("post_publish", { meta: { id: p?.id, title, push: true, sent }, visitor: null });
  }
  // once: tell everyone about family accounts (a card in the stack, no push)
  if (await one(`insert into kv(k,v) values('post_family',$1) on conflict (k) do nothing returning v`, [now]))
    await q("insert into posts(title, body, icon, url) values($1,$2,'grandma','/account#family')", ["חדש: חשבון משפחתי",
      "כמו באפליקציה של Yoto: מזמינים בן/בת זוג, סבא או סבתא, והכרטיסים שהם יוצרים כאן עולים ישר לנגן שלכם, בלי שיחברו Yoto בעצמם. מזמינים מעמוד החשבון."]);
  // once per deploy: open the main pages and tell the admin if one of them breaks
  const sha = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.RAILWAY_GIT_COMMIT_SHA || "").slice(0, 12);
  if (sha && process.env.SITE_URL && (await one(`insert into kv(k,v) values($1,$2) on conflict (k) do nothing returning v`, [`selfcheck_${sha}`, now]))) {
    const bad: string[] = [];
    for (const path of ["/", "/library", "/privacy", "/terms", "/manifest.webmanifest", "/api/img/icon/radio"]) {
      try { const r = await fetch(process.env.SITE_URL + path, { signal: AbortSignal.timeout(15000) }); if (r.status >= 500) bad.push(`${path} → ${r.status}`); }
      catch (e: any) { bad.push(`${path} → ${String(e?.message || e).slice(0, 60)}`); }
    }
    if (bad.length) {
      const { pushAdmins } = await import("./push");
      await pushAdmins({ title: "🐞 עמודים נשברו אחרי העדכון", body: bad.join("\n"), url: "/admin#issues", tag: "selfcheck" }).catch(() => {});
    }
  }
  // once: today's new features (a card in the stack, no push)
  if (await one(`insert into kv(k,v) values('post_tracks_levels',$1) on conflict (k) do nothing returning v`, [now]))
    await q("insert into posts(title, body, icon, url) values($1,$2,'plus','/home#mycards')", ["חדש: מוסיפים שירים לכרטיס קיים",
      "בעמוד העריכה של כל כרטיס אפשר עכשיו להוסיף רצועות מקישור או מהטלפון, והכרטיס מתעדכן בנגן. ועוד חדש: לכל אחד יש יצור בסטודיו שגדל עם הכרטיסים, וכוכבים על שיתוף לספרייה."]);
  // once: cards made in the Yoto app can come in and be edited here (a card in the stack, no push: Yotam's call)
  if (await one(`insert into kv(k,v) values('post_yoto_import',$1) on conflict (k) do nothing returning v`, [now]))
    await q("insert into posts(title, body, icon, url) values($1,$2,'refresh','/home?yimport=1')", ["חדש: סנכרון כרטיסים מ-Yoto",
      "מייבאים בלחיצה את הכרטיסים שיצרתם באפליקציית Yoto, ועורכים אותם כאן."]);
  // once: cards others shared with you in Yoto can come in too (a card in the stack, no push)
  if (await one(`insert into kv(k,v) values('post_shared_import',$1) on conflict (k) do nothing returning v`, [now]))
    await q("insert into posts(title, body, icon, url) values($1,$2,'refresh','/guide/shared-cards')", ["חדש: כרטיסים ששותפו איתכם ב-Yoto",
      "בסנכרון מ-Yoto אפשר עכשיו לבחור גם כרטיסים שאחרים שיתפו איתכם, להעתיק אותם לחשבון שלכם ולערוך אותם כאן."]);
  // once: 13 new card backgrounds (a card in the stack, no push)
  if (await one(`insert into kv(k,v) values('post_backgrounds_13',$1) on conflict (k) do nothing returning v`, [now]))
    await q("insert into posts(title, body, icon, url) values($1,$2,'palette','/home#mycards')", ["חדש: 13 רקעים חדשים לכרטיסים",
      "חורף ושלג, חנוכה, ספארי, חווה, דינוזאורים, עיר בלילה, לבבות, פיקניק, צבעים, חיות, כלי רכב, צורות ומספרים. בוחרים רקע כשיוצרים כרטיס או כשעורכים אותו."]);
  // once: links to our own series feeds now carry a signature (no download from outside); cards that follow one get the new link
  if (await one(`insert into kv(k,v) values('feeds_signed',$1) on conflict (k) do nothing returning v`, [now])) {
    const { feedUrl } = await import("./studio");
    for (const s of await q("select id, url from sources where url like '%/api/series/%/feed.xml'")) {
      const m = String(s.url).match(/\/api\/series\/([^/]+)\/feed\.xml$/);
      if (m) await q("update sources set url=$2 where id=$1", [s.id, feedUrl(m[1])]);
    }
  }
  // the admin's summary of alerts, three times a day
  await (await import("./push")).adminSummary().catch((e) => console.error("admin summary", e));
  // 0. episodes scheduled for now
  await (await import("./studio")).publishDue().catch((e) => console.error("publish due", e));
  // 1. the daily job (new episodes, cleanup, backup) should run every morning at 6:30
  // content whose owners asked us to remove it stays off the shelf
  // once: the YouTube helper was taken off the site for everyone but the owner; their waiting YouTube work stops
  if (await one(`insert into kv(k,v) values('yt_off',$1) on conflict (k) do nothing returning v`, [now])) {
    const owners = admins();
    const notMine = "job_id in (select j.id from jobs j join users u on u.id=j.user_id where not (lower(u.email) = any($1)))";
    await q(`update items set status='error', error='האתר לא מוריד יותר מיוטיוב' where kind='youtube' and status in ('waiting_helper','downloading','uploading_local','pending') and ${notMine}`, [owners]).catch((e) => console.error("yt off", e));
    await q(`update sources set status='error', error='האתר לא מוריד יותר מיוטיוב' where status in ('needs_helper','listing') and ${notMine}`, [owners]).catch((e) => console.error("yt off", e));
  }
  await (await import("./ownerfix")).probeSharedCard().catch((e) => console.error("probe shared", e));
  await (await import("./ownerfix")).probeRestore().catch((e) => console.error("probe restore", e));
  await (await import("./ownerfix")).redrawCovers().catch((e) => console.error("redraw covers", e));
  // podcast pictures: old podcast sources get theirs, and library cards made from a podcast get the podcast-picture cover
  await (await import("./podcast-art")).sourceArtPass().catch((e) => console.error("source art", e));
  await (await import("./podcast-art")).libraryArtPass().catch((e) => console.error("library art", e));
  await (await import("./podcast-art")).announceOnce().catch((e) => console.error("podcast cover post", e));
  await (await import("./yoto-import")).runRestoreQueue().catch((e) => console.error("restore queue", e));
  await (await import("./yoto-import")).runRedoPijama().catch((e) => console.error("redo pijama", e));
  await (await import("./yoto-import")).runReviveCard().catch((e) => console.error("revive card", e));
  await (await import("./mail")).runResetQueue().catch((e) => console.error("reset queue", e));
  await (await import("./mail")).runResetFollowups().catch((e) => console.error("reset followups", e));
  await (await import("./partners")).arrangePartners().catch((e) => console.error("partners arrange", e));
  await (await import("./ownerfix")).probeFamilyLibrary().catch((e) => console.error("probe", e));
  await (await import("./ownerfix")).runOwnerFix().catch((e) => console.error("owner fix", e));
  await (await import("./blocked")).purgeBlocked().catch((e) => console.error("purge blocked", e));
  await (await import("./blocked")).purgeBlockedCards().catch((e) => console.error("purge blocked cards", e));
  const cron = await one("select v from kv where k='cron_ok'");
  if (!cron) await q("insert into kv(k,v) values('cron_ok',$1) on conflict do nothing", [now]);
  else if (Number(cron.v) < now - 26 * 3600_000)
    await alertOnce("cron", 12 * 60, { title: "⏰ המשימה היומית לא רצה", body: "עברו יותר מ-26 שעות מהריצה האחרונה: פרקים חדשים, ניקוי וגיבוי מחכים. כדאי לבדוק את ה-Cron ב-Vercel." });
  // the nightly copy of the database (Railway service db-backup, repo folder backup/) leaves a new file in R2 every night;
  // looked at once an hour, and an alert at most twice a day while none is newer than 30 hours
  if (await one(`insert into kv(k,v) values('pg_backup_look',$1) on conflict (k) do update set v=$1 where kv.v < $2 returning v`, [now, now - 60 * 60_000])) {
    const { r2Ready, r2Newest } = await import("./r2");
    if (r2Ready()) {
      const last = await r2Newest("backups/postgres/daily/").catch((e) => { console.error("pg backup look", e); return undefined; });
      if (last === null || (last !== undefined && last < now - 30 * 3600_000))
        await alertOnce("pg_backup", 12 * 60, {
          title: "💾 הגיבוי הלילי לא נוצר",
          body: last ? `הגיבוי האחרון של מסד הנתונים ב-R2 נוצר לפני ${Math.round((now - last) / 3600_000)} שעות. כדאי לבדוק את השירות db-backup ב-Railway.`
            : "אין אף גיבוי של מסד הנתונים ב-R2. כדאי לבדוק את השירות db-backup ב-Railway.",
        });
    }
  }
  // 2. many failed tracks in the last hour (not the admin's own tests)
  const f = await q(`select coalesce(nullif(split_part(i.error, ':', 1), ''), 'שגיאה') as e, count(*)::int as n from items i join jobs j on j.id=i.job_id join users u on u.id=j.user_id
      where i.status='error' and i.updated_at > $1 and lower(u.email) <> all($2) group by 1 order by 2 desc`, [now - 3600_000, admins()]);
  const total = f.reduce((a, r) => a + Number(r.n), 0);
  if (total >= 5) await alertOnce("fails", 180, { title: `⚠️ ${total} רצועות נכשלו בשעה האחרונה`, body: `הכי נפוץ: ${String(f[0].e).slice(0, 90)} (${f[0].n})` });
  // 3. creations stuck for over two hours (once per creation)
  const { alertTrouble } = await import("./push");
  for (const j of await q("select id from jobs where status in ('resolving','processing') and updated_at < now() - interval '2 hours' and created_at > now() - interval '3 days' and not coalesce(alerted,false) limit 5"))
    await alertTrouble(j.id, "היצירה נתקעה כבר יותר משעתיים");
}

/** A server error (from instrumentation): one notification per kind of error per hour. */
export async function reportServerError(err: any, path: string) {
  const msg = String(err?.message || err || "שגיאה").replace(/\s+/g, " ").slice(0, 140);
  if (/NEXT_(REDIRECT|NOT_FOUND|HTTP_ERROR)|aborted|ECONNRESET/i.test(msg)) return;
  const key = "err_" + Buffer.from(msg.replace(/[0-9a-f]{8,}|\d+/gi, "#")).toString("base64url").slice(0, 40);
  await alertOnce(key, 60, { title: "🐞 שגיאה באתר", body: `${path}: ${msg}`.slice(0, 180) });
}
