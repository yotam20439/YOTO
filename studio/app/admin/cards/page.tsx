import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import { q } from "@/lib/db";
import { judge, extraWords } from "@/lib/rights";
import Top from "@/components/Top";
import AllCards, { type AdminCard } from "@/components/AllCards";

export const dynamic = "force-dynamic";
export const metadata = { title: "כל הכרטיסים – אדמין", robots: { index: false, follow: false } };

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

/** Where a track came from, by its address. */
function origin(url: string, kind: string): AdminCard["origins"][number] {
  if (kind === "youtube") return "youtube";
  if (url.startsWith("yoto:")) return "imported";
  if (url.startsWith("blob:") || url.startsWith("upload:")) return "upload";
  if (url.startsWith("libblob:") || url.startsWith("library:") || url.startsWith("yotocopy:")) return "library";
  return "links";
}

/**
 * Admin only: every card the users made on the site, shared to the library or not, to check them for content
 * that isn't theirs to use. Hidden: not linked anywhere public, and anyone else gets "not found".
 */
export default async function AllCardsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const u = await currentUser();
  if (!u) redirect("/?next=/admin/cards");
  if (!isAdmin(u.email)) notFound();

  const cards = await q(`select c.id, c.title, c.job_id, c.idx, c.created_at, c.yoto_card_id, c.user_id, us.name, us.email, us.blocked,
      l.id as lib_id, l.hidden as lib_hidden
    from cards c join users us on us.id=c.user_id left join library l on l.source_card=c.id
    where c.status='done' order by c.created_at desc limit 2000`);
  const jobs = [...new Set(cards.map((c: any) => c.job_id))];
  const items = jobs.length ? await q("select job_id, card_idx, title, icon, duration, url, kind from items where job_id = any($1) and included and status='ready' order by pos", [jobs]) : [];
  const sources = jobs.length ? await q("select job_id, url, kind from sources where job_id = any($1)", [jobs]) : [];
  // the same reasons the daily look finds, worked out fresh here; reasons the admin already cleared are left out
  const words = await extraWords();
  const cleared = new Set((await q("select card_id || ':' || rule as k from rights_flags where status='ok'").catch(() => [])).map((r: any) => r.k));
  const lastScan = Number((await q("select v from kv where k='rights_scan'").catch(() => []))[0]?.v || 0);
  const wordsText = (await q("select v from settings where k='rights_words'").catch(() => []))[0]?.v || "";
  const byCard = new Map<string, any[]>();
  for (const i of items) { const k = `${i.job_id}:${i.card_idx}`; if (!byCard.has(k)) byCard.set(k, []); byCard.get(k)!.push(i); }
  const srcByJob = new Map<string, any[]>();
  for (const s of sources) { if (!srcByJob.has(s.job_id)) srcByJob.set(s.job_id, []); srcByJob.get(s.job_id)!.push(s); }

  const list: AdminCard[] = cards.map((c: any) => {
    const its = byCard.get(`${c.job_id}:${c.idx}`) || [];
    const srcs = (srcByJob.get(c.job_id) || []).filter((s: any) => /^https?:/.test(s.url));
    const links = [...new Set([...srcs.map((s: any) => s.url), ...its.filter((i: any) => /^https?:/.test(i.url)).map((i: any) => i.url)])];
    const hosts = [...new Set(links.map(host).filter(Boolean))];
    const origins = [...new Set(its.map((i: any) => origin(String(i.url), i.kind)))];
    // a public audio link (not YouTube) can be listened to straight from its source
    const listen = its.find((i: any) => /^https?:/.test(i.url) && i.kind !== "youtube")?.url || null;
    const flags = judge(c, its.map((i: any) => ({ title: i.title, url: String(i.url), kind: i.kind })), srcs.map((s: any) => s.url), words).filter((f) => !cleared.has(`${c.id}:${f.rule}`));
    const suspect = flags.length > 0;
    return {
      id: c.id, title: c.title, created: +new Date(c.created_at), owner: { id: c.user_id, name: c.name || c.email, email: c.email, blocked: !!c.blocked },
      tracks: its.map((i: any) => ({ title: i.title, icon: i.icon, duration: Number(i.duration || 0) })),
      origins, hosts, links: links.slice(0, 30), listen, suspect, flags,
      library: c.lib_id ? (c.lib_hidden ? "hidden" : "shown") : "none", libId: c.lib_id || null, onYoto: !!c.yoto_card_id,
    };
  });

  return (
    <>
      <Top name={u.name} />
      <div className="wrap admin">
        <p style={{ margin: "0 0 6px" }}><a href="/admin">→ חזרה לאדמין</a></p>
        <h1>כל הכרטיסים 🔒</h1>
        <p className="muted small">כל הכרטיסים שמשתמשים יצרו באתר, כולל כאלה שלא שותפו בספרייה. רק את/ה רואה את העמוד הזה, והוא לא מקושר לשום מקום ציבורי.</p>
        <AllCards cards={list} suspectFirst={sp.suspect === "1"} lastScan={lastScan} words={wordsText} />
      </div>
    </>
  );
}
