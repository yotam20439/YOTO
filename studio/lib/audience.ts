import { q } from "./db";

/**
 * Who a post or a push is for. Empty = everyone. Every field narrows it down:
 * countries (ISO codes from the visitor's network), the site language, how many cards they made, how long ago they joined,
 * how long since they were last here, a Yoto connection, or a hand-picked list of users.
 */
export type Audience = {
  countries?: string[]; lang?: "he" | "en"; minCards?: number; maxCards?: number;
  joinedWithinDays?: number; joinedBeforeDays?: number; minLevel?: number; maxLevel?: number; inactiveDays?: number; activeWithinDays?: number; yoto?: boolean; users?: string[];
};

export function cleanAudience(a: any): Audience | null {
  if (!a || typeof a !== "object") return null;
  const num = (x: any) => (x === "" || x == null || isNaN(Number(x)) ? undefined : Math.max(0, Math.floor(Number(x))));
  const out: Audience = {
    countries: Array.isArray(a.countries) ? a.countries.map((c: any) => String(c).toUpperCase().slice(0, 2)).filter((c: string) => /^[A-Z]{2}$/.test(c)) : undefined,
    lang: a.lang === "he" || a.lang === "en" ? a.lang : undefined,
    minCards: num(a.minCards), maxCards: num(a.maxCards), joinedWithinDays: num(a.joinedWithinDays), joinedBeforeDays: num(a.joinedBeforeDays),
    minLevel: num(a.minLevel), maxLevel: num(a.maxLevel), inactiveDays: num(a.inactiveDays), activeWithinDays: num(a.activeWithinDays), yoto: a.yoto === true ? true : undefined,
    users: Array.isArray(a.users) ? a.users.map(String).filter(Boolean).slice(0, 500) : undefined,
  };
  if (!out.countries?.length) delete out.countries;
  if (!out.users?.length) delete out.users;
  for (const k of Object.keys(out) as (keyof Audience)[]) if (out[k] === undefined) delete out[k];
  return Object.keys(out).length ? out : null;
}

/** The ids of the users in this audience (only these, when `only` is given). */
export async function audienceIds(a: Audience | null, only?: string): Promise<string[]> {
  const w: string[] = ["not coalesce(u.blocked,false)"], p: any[] = [];
  const add = (sql: string, v?: any) => { if (v !== undefined) { p.push(v); sql = sql.replace("$?", `$${p.length}`); } w.push(sql); };
  if (only) add("u.id = $?", only);
  if (a?.users) add("u.id = any($?)", a.users);
  if (a?.countries) add("u.country = any($?)", a.countries);
  if (a?.lang) add(a.lang === "en" ? "u.lang = 'en'" : "coalesce(u.lang,'he') <> 'en'");
  const cards = "(select count(*) from cards c where c.user_id=u.id and c.status='done')";
  if (a?.minCards !== undefined) add(`${cards} >= $?`, a.minCards);
  if (a?.maxCards !== undefined) add(`${cards} <= $?`, a.maxCards);
  if (a?.minLevel !== undefined || a?.maxLevel !== undefined) {
    const { LEVELS, SCORE_SQL } = await import("./levels");
    if (a.minLevel !== undefined) add(`${SCORE_SQL} >= $?`, LEVELS[Math.min(a.minLevel, LEVELS.length - 1)].min);
    if (a.maxLevel !== undefined && a.maxLevel < LEVELS.length - 1) add(`${SCORE_SQL} < $?`, LEVELS[a.maxLevel + 1].min);
  }
  if (a?.joinedWithinDays !== undefined) add("u.created_at > now() - ($? || ' days')::interval", String(a.joinedWithinDays));
  if (a?.joinedBeforeDays !== undefined) add("u.created_at < now() - ($? || ' days')::interval", String(a.joinedBeforeDays));
  const seen = "(select max(e.ts) from events e where e.user_id=u.id)";
  if (a?.inactiveDays !== undefined) add(`coalesce(${seen}, u.created_at) < now() - ($? || ' days')::interval`, String(a.inactiveDays));
  if (a?.activeWithinDays !== undefined) add(`${seen} > now() - ($? || ' days')::interval`, String(a.activeWithinDays));
  if (a?.yoto) add("exists(select 1 from yoto_tokens t where t.user_id=u.id and t.refresh_token is not null)");
  return (await q(`select u.id from users u where ${w.join(" and ")}`, p)).map((r) => r.id as string);
}

export async function audienceSize(a: Audience | null) {
  const ids = await audienceIds(a);
  const push = ids.length ? Number((await q("select count(distinct user_id)::int as n from push_subs where user_id = any($1)", [ids]))[0]?.n || 0) : 0;
  return { users: ids.length, push };
}

export function describeAudience(a: Audience | null): string {
  if (!a) return "כולם";
  const parts: string[] = [];
  if (a.users) parts.push(`${a.users.length} משתמשים שנבחרו`);
  if (a.countries) parts.push(`מ-${a.countries.join(", ")}`);
  if (a.lang) parts.push(a.lang === "en" ? "באנגלית" : "בעברית");
  if (a.minCards !== undefined && a.maxCards !== undefined) parts.push(`${a.minCards}–${a.maxCards} כרטיסים`);
  else if (a.minCards !== undefined) parts.push(`${a.minCards}+ כרטיסים`);
  else if (a.maxCards !== undefined) parts.push(`עד ${a.maxCards} כרטיסים`);
  if (a.minLevel !== undefined || a.maxLevel !== undefined) parts.push(`דרגות ${(a.minLevel ?? 0) + 1}–${(a.maxLevel ?? 6) + 1}`);
  if (a.joinedWithinDays !== undefined) parts.push(`נרשמו ב-${a.joinedWithinDays} ימים האחרונים`);
  if (a.joinedBeforeDays !== undefined) parts.push(`נרשמו לפני יותר מ-${a.joinedBeforeDays} ימים`);
  if (a.inactiveDays !== undefined) parts.push(`לא נכנסו ${a.inactiveDays}+ ימים`);
  if (a.activeWithinDays !== undefined) parts.push(`נכנסו ב-${a.activeWithinDays} ימים האחרונים`);
  if (a.yoto) parts.push("עם Yoto מחובר");
  return parts.join(" · ");
}
