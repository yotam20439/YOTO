import { q } from "./db";
import { judge, extraWords, type Flag } from "./rights";
import { REVIEW } from "./library";

/**
 * The admin's "to check" panel: cards shared to the library that wait for approval, and cards the copyright look
 * flagged. A waiting card is also judged on the spot, so a suspicious share shows its reasons before it's approved.
 */

export type PendingRow = {
  id: string; title: string; about: string; owner: string; owner_name: string | null; owner_blocked: boolean; created: number;
  tracks: { title: string; icon: string | null; duration: number }[]; flags: Flag[];
};
export type SuspectRow = {
  cardId: string; title: string; owner: string; owner_name: string | null; owner_blocked: boolean; created: number;
  flags: Flag[]; libId: string | null; library: "none" | "shown" | "hidden" | "pending";
};

const LEVEL: Record<string, number> = { high: 0, medium: 1, low: 2 };
const byLevel = (a: Flag, b: Flag) => (LEVEL[a.level] ?? 3) - (LEVEL[b.level] ?? 3);

export async function pendingQueue(): Promise<PendingRow[]> {
  const rows = await q(`select l.id, l.title, l.about, l.owner, l.tracks, l.source_card, l.updated_at, u.name as owner_name, u.blocked as owner_blocked
    from library l left join users u on u.id=l.owner where l.hidden and l.hidden_by=$1 order by l.updated_at asc`, [REVIEW]);
  if (!rows.length) return [];
  const words = await extraWords();
  const cards = rows.map((r: any) => r.source_card).filter(Boolean);
  // the reasons the daily look already stored for the card behind the share, unless the admin cleared them
  const stored = cards.length ? await q("select card_id, rule, level, detail from rights_flags where status='new' and card_id = any($1)", [cards]) : [];
  const cleared = new Set((cards.length ? await q("select card_id || ':' || rule as k from rights_flags where status='ok' and card_id = any($1)", [cards]) : []).map((r: any) => r.k));
  return rows.map((r: any) => {
    const tracks = (typeof r.tracks === "string" ? JSON.parse(r.tracks) : r.tracks) || [];
    const fresh = judge({ title: String(r.title) }, tracks.map((t: any) => ({ title: String(t.title || ""), url: String(t.url || ""), kind: String(t.kind || "") })), [], words)
      .filter((f) => !cleared.has(`${r.source_card}:${f.rule}`));
    const flags = new Map<string, Flag>();
    for (const f of [...stored.filter((s: any) => s.card_id === r.source_card), ...fresh]) if (!flags.has(f.rule)) flags.set(f.rule, { rule: f.rule, level: f.level, detail: f.detail });
    return {
      id: r.id, title: r.title, about: r.about || "", owner: r.owner, owner_name: r.owner_name, owner_blocked: !!r.owner_blocked, created: Number(r.updated_at || 0),
      tracks: tracks.map((t: any) => ({ title: String(t.title || ""), icon: t.icon || null, duration: Number(t.duration || 0) })),
      flags: [...flags.values()].sort(byLevel),
    };
  });
}

export async function suspectQueue(): Promise<SuspectRow[]> {
  const rows = await q(`select f.card_id, c.title, c.user_id, c.created_at, u.name as owner_name, u.blocked as owner_blocked, l.id as lib_id, l.hidden as lib_hidden, l.hidden_by as lib_by,
      json_agg(json_build_object('rule', f.rule, 'level', f.level, 'detail', f.detail)) as flags
    from rights_flags f join cards c on c.id=f.card_id left join users u on u.id=c.user_id left join library l on l.source_card=c.id
    where f.status='new' group by f.card_id, c.title, c.user_id, c.created_at, u.name, u.blocked, l.id, l.hidden, l.hidden_by
    order by min(case f.level when 'high' then 0 when 'medium' then 1 else 2 end), max(f.at) desc limit 200`).catch(() => []);
  return rows.map((r: any) => ({
    cardId: r.card_id, title: r.title, owner: r.user_id, owner_name: r.owner_name, owner_blocked: !!r.owner_blocked, created: +new Date(r.created_at),
    flags: ((typeof r.flags === "string" ? JSON.parse(r.flags) : r.flags) as Flag[]).sort(byLevel),
    libId: r.lib_id || null,
    library: !r.lib_id ? "none" : !r.lib_hidden ? "shown" : r.lib_by === REVIEW ? "pending" : "hidden",
  }));
}
