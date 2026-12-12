/**
 * One-off work on the owner's own Yoto cards, queued in settings('owner_cards_fix') as JSON:
 * [{ cardId, cover?: a PNG's path on this site (e.g. /owner-cover-x.png), firstTitle?: string, dropFirst?: boolean }]
 * Run from the background watch; the result goes to settings('owner_cards_fix_result'). Touches no one else's account.
 */
import { one, q } from "./db";
import { isOwner } from "./track";
import * as yoto from "./yoto";

type Fix = { cardId: string; cover?: string; firstTitle?: string; dropFirst?: boolean };

export async function runOwnerFix() {
  const row = await one("select v from settings where k='owner_cards_fix'").catch(() => null);
  if (!row?.v) return;
  await q("delete from settings where k='owner_cards_fix'");
  const users = await q("select u.id, u.email from users u join yoto_tokens t on t.user_id=u.id");
  const owner = users.find((u: any) => isOwner(u.email));
  const log: string[] = [];
  if (!owner) log.push("no owner with Yoto connected");
  else for (const f of JSON.parse(row.v) as Fix[]) {
    try {
      const card = await yoto.getContent(owner.id, f.cardId);
      if (!card?.cardId) { log.push(`${f.cardId}: not found`); continue; }
      let chapters: any[] = card.content?.chapters || [];
      if (f.dropFirst && chapters.length > 1) chapters = chapters.slice(1);
      if (f.firstTitle && chapters[0]) { chapters[0].title = f.firstTitle; if (chapters[0].tracks?.[0]) chapters[0].tracks[0].title = f.firstTitle; }
      chapters.forEach((c, i) => { const key = String(i + 1).padStart(2, "0"); c.key = key; c.overlayLabel = String(i + 1);
        (c.tracks || []).forEach((t: any) => { t.key = key; t.overlayLabel = String(i + 1); }); });
      const metadata = { ...(card.metadata || {}) };
      if (f.cover) {
        const r = await fetch(new URL(f.cover, process.env.APP_URL || "https://stud-yo.vercel.app"));
        if (!r.ok) throw new Error(`cover ${f.cover} → ${r.status}`);
        metadata.cover = { imageL: await yoto.uploadCover(owner.id, Buffer.from(await r.arrayBuffer())) };
      }
      await yoto.postContent(owner.id, { cardId: card.cardId, title: card.title, content: { ...(card.content || {}), chapters }, metadata });
      log.push(`${f.cardId} (${card.title}): ok, ${chapters.length} tracks`);
    } catch (e: any) { log.push(`${f.cardId}: ${String(e?.message || e).slice(0, 200)}`); }
  }
  await q("insert into settings(k,v,updated_at) values('owner_cards_fix_result',$1,$2) on conflict (k) do update set v=$1, updated_at=$2", [log.join("\n"), Date.now()]);
}

/**
 * Once: a read-only look at how the owner's Yoto family library marks each card (own, shared with them, bought),
 * so cards shared with a user can be brought in without letting bought cards in. Nothing in Yoto changes.
 * The result (field names and a few values per card, no audio links) goes to settings('probe_family_library').
 */
export async function probeFamilyLibrary() {
  if (!(await one("insert into kv(k,v) values('probe_family_lib_1',$1) on conflict (k) do nothing returning v", [Date.now()]))) return;
  const users = await q("select u.id, u.email from users u join yoto_tokens t on t.user_id=u.id");
  const owner = users.find((u: any) => isOwner(u.email));
  let out: any;
  try {
    if (!owner) throw new Error("no owner with Yoto connected");
    const d = await yoto.familyLibrary(owner.id);
    const cards: any[] = d.cards || d.library || (Array.isArray(d) ? d : []);
    const mine = new Set((await yoto.listMine(owner.id)).map((c) => c.cardId));
    const pick = (o: any) => { const r: any = {}; for (const [k, v] of Object.entries(o || {})) r[k] = v && typeof v === "object" ? (Array.isArray(v) ? `[${v.length}]` : `{${Object.keys(v).join(",")}}`) : v; return r; };
    out = { topKeys: Object.keys(d || {}), count: cards.length, mineCount: mine.size,
      cards: cards.slice(0, 40).map((c: any) => ({ ...pick(c), card: pick(c.card), metadata: pick(c.card?.metadata || c.metadata), mine: mine.has(c.cardId || c.card?.cardId) })) };
  } catch (e: any) { out = { error: String(e?.message || e).slice(0, 300) }; }
  await q("insert into settings(k,v,updated_at) values('probe_family_library',$1,$2) on conflict (k) do update set v=$1, updated_at=$2", [JSON.stringify(out).slice(0, 60000), Date.now()]);
}

/**
 * Once per request: which Yoto call gives the tracks of a card someone shared with the owner (settings 'probe_shared_card': a card id).
 * Read-only. Keeps only status codes, field names and the start of each track link (no full signed links).
 */
export async function probeSharedCard() {
  const row = await one("delete from settings where k='probe_shared_card' returning v").catch(() => null);
  if (!row?.v) return;
  const users = await q("select u.id, u.email from users u join yoto_tokens t on t.user_id=u.id");
  const owner = users.find((u: any) => isOwner(u.email));
  if (!owner) return;
  const id = encodeURIComponent(String(row.v));
  const out: any[] = [];
  for (const path of [`/content/${id}`, `/content/${id}?playable=true`, `/content/${id}?playable=true&signingType=s3`, `/card/${id}`, `/card/details/${id}`, `/card/family/library/${id}`]) {
    try {
      const r = await yoto.rawGet(owner.id, path);
      let shape: any = r.body.slice(0, 160);
      try {
        const d = JSON.parse(r.body); const c = d.card || d;
        const ch = c?.content?.chapters || [];
        shape = { top: Object.keys(d), card: Object.keys(c || {}).slice(0, 30), chapters: ch.length,
          track: ch[0]?.tracks?.[0] ? Object.keys(ch[0].tracks[0]) : null, url: String(ch[0]?.tracks?.[0]?.trackUrl || "").slice(0, 14) };
      } catch {}
      out.push({ path, status: r.status, shape });
    } catch (e: any) { out.push({ path, error: String(e?.message || e).slice(0, 200) }); }
  }
  await q("insert into settings(k,v,updated_at) values('probe_shared_result',$1,$2) on conflict (k) do update set v=$1, updated_at=$2", [JSON.stringify(out), Date.now()]);
}

/**
 * One-off, read-only (settings 'probe_restore' = JSON list of user ids): for the two restored Pijama cards, which of the
 * user's cards carry that title (live and deleted, with ids and dates), and whether the restored card's tracks play
 * (status of each signed track link, never the link itself). Result in settings 'probe_restore_result'.
 */
export async function probeRestore() {
  const row = await one("delete from settings where k='probe_restore' returning v").catch(() => null);
  if (!row?.v) return;
  const out: any[] = [];
  for (const userId of JSON.parse(row.v) as string[]) {
    try {
      const mine = await one("select yoto_card_id from cards where user_id=$1 and yoto_card_id is not null and title ilike '%פיג%' order by created_at desc limit 1", [userId]);
      const all = await yoto.listMineWithDeleted(userId);
      const same = all.filter((c: any) => /פיג|pij/i.test(String(c.title || "")))
        .map((c: any) => ({ id: c.cardId, title: c.title, deleted: !!(c.deleted || c.deletedAt), deletedAt: c.deletedAt || null, created: c.createdAt || null, updated: c.updatedAt || null }));
      const play: any = { card: mine?.yoto_card_id };
      if (mine?.yoto_card_id) {
        const r = await yoto.rawGet(userId, `/content/${encodeURIComponent(mine.yoto_card_id)}?playable=true`);
        play.status = r.status;
        try {
          const c = JSON.parse(r.body).card || {};
          const tracks = (c.content?.chapters || []).flatMap((ch: any) => ch.tracks || []);
          play.tracks = tracks.length;
          play.withUrl = tracks.filter((t: any) => /^https?:/.test(String(t.trackUrl || ""))).length;
          play.firstUrl = String(tracks[0]?.trackUrl || "").slice(0, 12);
          // do the first three links actually answer with audio?
          play.checks = [];
          for (const t of tracks.slice(0, 3)) {
            const u = String(t.trackUrl || "");
            if (!/^https?:/.test(u)) { play.checks.push("no link"); continue; }
            const h = await fetch(u, { method: "GET", headers: { Range: "bytes=0-1" } }).catch((e) => ({ status: 0, headers: new Headers(), err: String(e) }) as any);
            play.checks.push(`${h.status} ${h.headers?.get?.("content-type") || ""}`);
          }
        } catch (e: any) { play.parse = String(e?.message || e).slice(0, 120); }
      }
      out.push({ userId, cards: same, play });
    } catch (e: any) { out.push({ userId, error: String(e?.message || e).slice(0, 200) }); }
  }
  await q("insert into settings(k,v,updated_at) values('probe_restore_result',$1,$2) on conflict (k) do update set v=$1, updated_at=$2", [JSON.stringify(out), Date.now()]);
}

/**
 * Covers drawn before 11 Dec 2026 showed every track icon drawn for a track ("p:…") as a star. While settings
 * 'redraw_covers' is set, each background round redraws up to 10 of those covers (the admin's own first) with the
 * same title, theme, photo and icons, saves it on the site (and on the card's library entry), and puts it on the card
 * in Yoto: the card is read and saved back with only its cover changed. The first Yoto error stops the run.
 * Progress and errors: settings 'redraw_covers_result'.
 */
export async function redrawCovers() {
  const on = await one("select v from settings where k='redraw_covers'").catch(() => null);
  if (!on?.v) return;
  const { coverPng, chooseIcons } = await import("./art");
  const rows = await q(`select c.*, u.email from cards c join users u on u.id=c.user_id
      where c.status='done' and not coalesce(c.exact_cover,false) and c.icons::text like '%"p:%' and not coalesce(c.cover_redrawn,false)
        and not exists (select 1 from jobs j where j.id=c.job_id and j.imported) -- a card from the Yoto app keeps its own cover
      order by (u.email = any($1)) desc, c.created_at limit 10`, [String(process.env.ADMIN_EMAILS || "").split(",").map((x) => x.trim().toLowerCase())]);
  const prev = String((await one("select v from settings where k='redraw_covers_result'").catch(() => null))?.v || "");
  const log: string[] = [];
  let stop = false;
  for (const c of rows) {
    try {
      const items = await q("select title from items where job_id=$1 and card_idx=$2 and included order by pos", [c.job_id, c.idx]);
      const titles = items.map((x: any) => x.title);
      const names: string[] = typeof c.icons === "string" ? JSON.parse(c.icons) : c.icons;
      const cover = await coverPng(c.title, "", chooseIcons(titles.length ? titles : [c.title], c.title), c.title,
        { theme: c.theme || undefined, photo: c.photo ? Buffer.from(c.photo, "base64") : null, iconRefs: names });
      const b64 = cover.toString("base64");
      await q("update cards set cover_png=$2, cover_redrawn=true where id=$1", [c.id, b64]);
      await q("update library set cover_png=$2 where source_card=$1", [c.id, b64]);
      if (c.yoto_card_id) {
        const owner = c.yoto_user || c.user_id;
        const card = await yoto.getContent(owner, c.yoto_card_id);
        if (!card?.cardId) { log.push(`${c.id} "${c.title}": site only (not in Yoto any more)`); continue; }
        const metadata = { ...(card.metadata || {}), cover: { imageL: await yoto.uploadCover(owner, cover) } };
        await yoto.postContent(owner, { cardId: card.cardId, title: card.title, content: card.content || {}, metadata });
        log.push(`${c.id} "${c.title}": site + Yoto`);
      } else log.push(`${c.id} "${c.title}": site`);
    } catch (e: any) {
      log.push(`${c.id} "${c.title}": STOPPED, ${String(e?.message || e).slice(0, 200)}`);
      stop = true; break;
    }
  }
  if (stop || !rows.length) await q("delete from settings where k='redraw_covers'");
  if (!rows.length) log.push("done: no covers left to redraw");
  await q("insert into settings(k,v,updated_at) values('redraw_covers_result',$1,$2) on conflict (k) do update set v=$1, updated_at=$2",
    [(prev ? prev + "\n" : "") + log.join("\n"), Date.now()]);
}
