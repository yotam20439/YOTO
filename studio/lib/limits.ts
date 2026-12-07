import { one } from "./db";
import { isAdmin } from "./track";

/** Daily limits per user, so one person can't use up the free quota for everyone. The admin has none. */
const LIMITS: Record<string, [number, string]> = {
  job_create: [20, "כרטיסים חדשים"],
  library_share: [10, "שיתופים בספרייה"],
  library_request: [10, "בקשות"],
  library_report: [20, "דיווחים"],
  invite_create: [10, "קישורי הקלטה"],
  mix: [20, "מיקסים"],
  personal_request: [3, "בקשות לכרטיס אישי"],
};
export async function overLimit(u: { id: string; email: string }, type: keyof typeof LIMITS): Promise<string | null> {
  if (isAdmin(u.email)) return null;
  const [max, what] = LIMITS[type];
  const r = await one("select count(*)::int as n from events where user_id=$1 and type=$2 and ts > now() - interval '24 hours'", [u.id, type]);
  return Number(r?.n) >= max ? `הגעתם למגבלה היומית: ${max} ${what} ב-24 שעות. אפשר להמשיך מחר 🙂` : null;
}
