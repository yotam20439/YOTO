import { createHmac } from "crypto";
import { q, one, newId } from "./db";
import { siteUrl } from "@/lib/site";

/**
 * Personal cards, a pilot: a family asks for a story made for their child (name, age, what they love, the occasion).
 * The admin writes it in the studio, ElevenLabs reads it, the admin listens, and sends it here: it becomes a card in
 * the family's own Yoto. It never goes to the library. Free while it's a pilot, with a cap on open requests.
 */
export const AGES = ["2-3", "3-4", "4-5", "5-6", "6-8", "8+"];
export const OCCASIONS = ["יום הולדת", "לפני השינה", "אח/ות חדש/ה", "מעבר דירה או גן חדש", "סתם כי כיף", "אחר"];
const OPEN = ["new", "making"];
export const STATUS: Record<string, string> = { new: "התקבלה", making: "בהכנה", sent: "נשלחה ל-Yoto", declined: "לא נוכל להכין" };
const cap = async () => Number((await one("select v from kv where k='personal_cap'"))?.v || 20);

const clean = (v: any, n: number) => String(v || "").replace(/\s+/g, " ").trim().slice(0, n);

/** Is there room in the pilot right now? */
export async function pilotOpen() {
  const n = Number((await one("select count(*)::int as n from personal_requests where status = any($1)", [OPEN]))?.n || 0);
  return n < (await cap());
}

export async function requestPersonal(userId: string, b: any) {
  const child = clean(b.child_name, 40);
  if (!child) throw new Error("צריך את שם הילד/ה");
  const age = AGES.includes(String(b.age)) ? String(b.age) : "";
  const loves = clean(b.loves, 200);
  const occasion = clean(b.occasion, 80);
  const details = String(b.details || "").trim().slice(0, 600);
  if (!loves) throw new Error("ספרו לנו מה הוא/היא אוהב/ת, כדי שהסיפור יהיה באמת שלו/ה");
  if (await one("select 1 from personal_requests where user_id=$1 and status = any($2)", [userId, OPEN])) throw new Error("כבר יש לכם בקשה פתוחה. נשמח לקבל עוד אחת אחרי שהכרטיס יגיע 🙂");
  if (!(await pilotOpen())) throw new Error("הפיילוט מלא כרגע. נסו שוב בעוד כמה ימים!");
  const id = newId("pr_");
  await q(`insert into personal_requests(id,user_id,child_name,age,loves,occasion,details,updated_at) values($1,$2,$3,$4,$5,$6,$7,$8)`,
    [id, userId, child, age, loves, occasion, details, Date.now()]);
  await (await import("./push")).notifyAdmins({ title: "✨ בקשה לכרטיס אישי", body: `סיפור ל${child}${age ? ` (${age})` : ""}${occasion ? `, ${occasion}` : ""}`, url: "/admin#growth", tag: `pr-${id}` }).catch(() => {});
  return id;
}

export async function myRequests(userId: string) {
  return q("select id, child_name, age, loves, occasion, details, status, note, job_id, created_at from personal_requests where user_id=$1 order by created_at desc limit 10", [userId]);
}

/** A family can take back a request nobody has started on. */
export async function cancelRequest(userId: string, id: string) {
  await q("delete from personal_requests where id=$1 and user_id=$2 and status='new'", [id, userId]);
}

export async function adminList() {
  const reqs = await q(`select p.*, u.name, u.email, exists(select 1 from yoto_tokens t where t.user_id=p.user_id) as yoto
                        from personal_requests p join users u on u.id=p.user_id order by (p.status = any($1)) desc, p.created_at desc limit 60`, [OPEN]);
  // productions that can be sent: read to the end, not part of a series
  const originals = await q(`select id, title, status, created_at from originals where series_id is null and status in ('ready','published') order by created_at desc limit 40`);
  return { requests: reqs, originals, cap: await cap() };
}

export async function adminSet(id: string, b: { status?: string; note?: string }) {
  const status = b.status && ["new", "making", "declined"].includes(b.status) ? b.status : null;
  await q("update personal_requests set status=coalesce($2,status), note=coalesce($3,note), updated_at=$4 where id=$1",
    [id, status, b.note === undefined ? null : clean(b.note, 300), Date.now()]);
  if (status === "declined") {
    const r = await one("select user_id, child_name from personal_requests where id=$1", [id]);
    if (r) await (await import("./push")).notify(r.user_id, { title: "על הבקשה לכרטיס אישי", body: `לצערנו לא נוכל להכין את הסיפור ל${r.child_name} הפעם. הפרטים בעמוד הכרטיס האישי.`, url: "/personal" }).catch(() => {});
  }
}

export async function setCap(n: number) {
  n = Math.max(0, Math.min(500, Math.floor(Number(n) || 0)));
  await q("insert into kv(k,v) values('personal_cap',$1) on conflict (k) do update set v=$1", [n]);
  return n;
}

/** The audio of a sent request is fetched by our own server only (when it builds the card): signed links. */
export const audioSig = (id: string, n: number) => createHmac("sha256", `personal:${process.env.SESSION_SECRET || "dev-secret"}`).update(`${id}:${n}`).digest("base64url").slice(0, 22);
// on the test site the links point at the test site itself (its own database holds the request)
const audioUrl = (origin: string, id: string, n: number) => `${process.env.VERCEL_ENV === "preview" || !process.env.VERCEL ? origin.replace(/\/$/, "") : siteUrl(origin)}/api/personal/${id}/a/${n}?k=${audioSig(id, n)}`;

export async function requestAudio(id: string, n: number) {
  const r = await one("select original_id from personal_requests where id=$1 and status='sent'", [id]);
  if (!r?.original_id) return null;
  const { finalTracks } = await import("./originals");
  const o = await one("select tracks, mixed from originals where id=$1", [r.original_id]);
  return o ? finalTracks(o)[n] || null : null;
}

/** Sends a finished production to the family: a new card in their Yoto, built like any other (from our signed links). */
export async function deliver(id: string, originalId: string, origin: string) {
  const r = await one("select * from personal_requests where id=$1", [id]);
  if (!r) throw new Error("הבקשה לא נמצאה");
  const { finalTracks } = await import("./originals");
  const o = await one("select * from originals where id=$1", [originalId]);
  if (!o) throw new Error("ההפקה לא נמצאה");
  const tracks = finalTracks(o);
  const segs = typeof o.segments === "string" ? JSON.parse(o.segments) : o.segments || [];
  const read = typeof o.tracks === "string" ? JSON.parse(o.tracks) : o.tracks || [];
  if (!tracks.length || (!o.mixed && read.length < segs.length)) throw new Error("ההפקה עוד לא הוקראה עד הסוף");
  await q("update personal_requests set status='sent', original_id=$2, updated_at=$3 where id=$1", [id, originalId, Date.now()]);
  const jobId = newId("j_");
  await q("insert into jobs(id,user_id,title,status) values($1,$2,$3,'processing')", [jobId, r.user_id, o.title]);
  const sid = newId("s_");
  await q("insert into sources(id,job_id,url,kind,status,label) values($1,$2,$3,'online','ready',$4)", [sid, jobId, `personal:${id}`, "כרטיס אישי מ-Yoto Studio"]);
  for (const [i, t] of tracks.entries()) {
    await q(`insert into items(id,job_id,source_id,pos,card_idx,title,url,kind,duration,included,status,icon) values($1,$2,$3,$4,0,$5,$6,'online',$7,true,'pending',$8)`,
      [newId("i_"), jobId, sid, i + 1, t.title, audioUrl(origin, id, i), t.duration, t.icon || null]);
  }
  await q("insert into cards(id,job_id,user_id,idx,title,theme,photo) values($1,$2,$3,0,$4,$5,$6)", [newId("c_"), jobId, r.user_id, o.title, o.theme || null, o.photo || null]);
  await q("update personal_requests set job_id=$2 where id=$1", [id, jobId]);
  (await import("./kick")).kick(origin, jobId);
  await (await import("./track")).track("personal_sent", { userId: r.user_id, meta: { request: id } });
  await (await import("./push")).notify(r.user_id, { title: "✨ הכרטיס האישי בדרך!", body: `הסיפור ל${r.child_name} עולה עכשיו ל-Yoto שלכם.`, url: `/jobs/${jobId}` }).catch(() => {});
  return jobId;
}
