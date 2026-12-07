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
