import { q, one } from "./db";

/**
 * Studio levels: a pixel creature that grows with the cards you make.
 * A card you built yourself counts 1; a card added from the library counts ½.
 */
export const LEVELS = [
  { min: 0, name: "ביצת פיקסל", icon: "lv_egg" },
  { min: 1, name: "אפרוח מצייץ", icon: "lv_chick" },
  { min: 3, name: "ציפור שרה", icon: "lv_bird" },
  { min: 6, name: "תוכי פטפטן", icon: "lv_parrot" },
  { min: 11, name: "ינשוף סיפורים", icon: "lv_owl" },
  { min: 21, name: "עוף החול המוזיקלי", icon: "lv_phoenix" },
  { min: 41, name: "דרקון האגדות", icon: "lv_dragon" },
] as const;

/** SQL for a user's points (u.id in scope). */
export const SCORE_SQL = `(select coalesce(sum(case when j.imported or j.mix then 0 when j.lib is not null then 0.5 else 1 end), 0) from cards c join jobs j on j.id=c.job_id where c.user_id=u.id and c.status='done')`;

export function levelOf(score: number) {
  let i = 0;
  for (let k = 0; k < LEVELS.length; k++) if (score >= LEVELS[k].min) i = k;
  const next = LEVELS[i + 1];
  const from = LEVELS[i].min, to = next?.min ?? from;
  return { index: i, name: LEVELS[i].name, icon: LEVELS[i].icon, score, next: next ? { name: next.name, icon: next.icon, left: Math.max(0, Math.ceil((next.min - score) * 2) / 2) } : null,
    pct: next ? Math.max(6, Math.round(((score - from) / (to - from)) * 100)) : 100 };
}

/** Sharing bonus: stars for cards shared to the library (1 share ★, 5 ★★, 10+ ★★★). */
export const STAR_AT = [1, 5, 10];
export const SHARES_SQL = `(select count(*) from library l where l.owner=u.id and not l.hidden)`;
export function starsOf(shares: number) {
  const stars = STAR_AT.filter((n) => shares >= n).length;
  const next = STAR_AT[stars];
  return { shares, stars, nextAt: next ?? null, left: next ? next - shares : 0 };
}

/** The site's admins get a level of their own, above the dragon. */
export const FOUNDER = { name: "מייסד הסטודיו", icon: "lv_founder" };
export function founderLevel(score: number) {
  return { index: LEVELS.length, name: FOUNDER.name, icon: FOUNDER.icon, score, next: null, pct: 100 };
}

export async function userLevel(userId: string) {
  const r = await one(`select u.email, ${SCORE_SQL} as s, ${SHARES_SQL} as sh from users u where u.id=$1`, [userId]);
  const { isAdmin } = await import("./track");
  const score = Number(r?.s || 0);
  return { ...(isAdmin(r?.email) ? founderLevel(score) : levelOf(score)), ...starsOf(Number(r?.sh || 0)) };
}
