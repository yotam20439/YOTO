import { q } from "./db";
import { THEMES, pickTheme } from "./art";

/** Small stable hash, so the same title always breaks ties the same way. */
function hash(s: string) { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0)!; h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }

/** How many of this user's cards (and shelf entries) already use each background. */
export async function themeUse(userId: string): Promise<Map<string, number>> {
  const m = new Map<string, number>();
  const rows = await q(`select theme from cards where user_id=$1 and theme is not null and photo is null
                        union all select theme from library where owner=$1 and theme is not null`, [userId]).catch(() => []);
  for (const r of rows) m.set(r.theme, (m.get(r.theme) || 0) + 1);
  return m;
}

/**
 * Backgrounds ranked for a card: the one that fits its content first — but a background the user already
 * has on other cards drops down, so every card ends up looking different.
 */
// backgrounds that also suit the same kind of content, best first
const NEAR: Record<string, string[]> = {
  night: ["space", "stories", "sunset", "sky"], stories: ["night", "rainbow", "space", "forest"], morning: ["sky", "meadow", "rainbow", "candy"],
  sea: ["sky", "sunset", "meadow"], space: ["night", "stories", "confetti"], confetti: ["candy", "rainbow", "morning"],
  forest: ["meadow", "sky", "stories"], meadow: ["forest", "sky", "morning"], rainbow: ["confetti", "candy", "morning", "sky"],
  sky: ["meadow", "morning", "sea"], candy: ["confetti", "rainbow", "morning"], sunset: ["sea", "night", "sky"],
};

export function rankThemes(text: string, use: Map<string, number>): string[] {
  const fit = pickTheme(text);
  const near = NEAR[fit] || [];
  const affinity = (id: string) => (id === fit ? 3 : near.includes(id) ? 2 - near.indexOf(id) * 0.3 : 0);
  return Object.keys(THEMES)
    .map((id) => ({ id, s: affinity(id) - (use.get(id) || 0) * 2.5 + hash(text + id) * 0.6 }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.id);
}

/** Gives each title of a batch its own background, in order (cards made together never share one). */
export async function autoThemes(userId: string, titles: string[]): Promise<string[]> {
  const use = await themeUse(userId);
  return titles.map((t) => {
    const pick = rankThemes(t, use)[0];
    use.set(pick, (use.get(pick) || 0) + 1);
    return pick;
  });
}
