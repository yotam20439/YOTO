import { q, one } from "./db";

/**
 * The poll on the home page. One at a time: change POLL for the next one (a new id starts a new count).
 * It shows from its start for a week; the results are on /admin/poll.
 */
export const POLL = {
  id: "app_2026_12",
  question: "אנחנו חושבים לייצר אפליקציה. באיזו צורה אתם משתמשים היום באתר?",
  options: [
    { id: "iphone", label: "אייפון", icon: "phone" },
    { id: "android", label: "אנדרואיד", icon: "phone" },
    { id: "desktop", label: "דסקטופ", icon: "laptop" },
  ],
  start: Date.parse("2026-12-10T17:30:00+02:00"),
  until: Date.parse("2026-12-17T17:30:00+02:00"),
};
export const pollOpen = (now = Date.now()) => now >= POLL.start - 3600_000 && now < POLL.until;

export async function myVote(userId: string) {
  return ((await one("select choice from poll_votes where poll=$1 and user_id=$2", [POLL.id, userId]))?.choice as string) || null;
}
export async function vote(userId: string, choice: string) {
  if (!POLL.options.some((o) => o.id === choice)) throw new Error("בחירה לא מוכרת");
  if (!pollOpen()) throw new Error("הסקר כבר נסגר");
  await q(`insert into poll_votes(poll, user_id, choice) values($1,$2,$3)
           on conflict (poll, user_id) do update set choice=$3, at=now()`, [POLL.id, userId, choice]);
}
/** Counts per option, for the results page. */
export async function results() {
  const rows = await q("select choice, count(*)::int as n from poll_votes where poll=$1 group by choice", [POLL.id]);
  const by = new Map(rows.map((r: any) => [r.choice, Number(r.n)]));
  const total = rows.reduce((a: number, r: any) => a + Number(r.n), 0);
  return { total, options: POLL.options.map((o) => ({ ...o, n: by.get(o.id) || 0, pct: total ? Math.round(((by.get(o.id) || 0) / total) * 1000) / 10 : 0 })) };
}
