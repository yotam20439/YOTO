import { q, one } from "./db";

/**
 * Voluntary support: a link to a Bit (or similar) payment page that the admin sets from the admin page.
 * Nothing is collected here: the payment happens on the payment app's side. No link set → nothing is shown.
 */
export async function donateUrl(): Promise<string | null> {
  try { return ((await one("select v from settings where k='donate_url'"))?.v as string) || null; } catch { return null; }
}

export async function setDonateUrl(url: string) {
  url = String(url || "").trim();
  if (!url) { await q("delete from settings where k='donate_url'"); return null; }
  let u: URL;
  try { u = new URL(url); } catch { throw new Error("זה לא נראה כמו קישור"); }
  if (u.protocol !== "https:") throw new Error("הקישור צריך להתחיל ב-https://");
  await q("insert into settings(k,v,updated_at) values('donate_url',$1,$2) on conflict (k) do update set v=$1, updated_at=$2", [u.toString(), Date.now()]);
  return u.toString();
}
