import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin, isLibrarian } from "@/lib/track";
import { isConnected } from "@/lib/yoto";
import Top from "@/components/Top";
import LibraryView from "@/components/LibraryView";
import Ico from "@/components/Ico";
import { LIVE_PARTNERS as PARTNERS } from "@/lib/partners";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "ספריית כרטיסים מוכנים – Yoto Studio" };

export default async function Library() {
  const u = await currentUser().catch(() => null);
  if (!u) redirect("/?next=/library");
  // podcasts whose creators share with the site: a card for each, at the top of the library
  const covers = new Map((await q("select id, updated_at from library where id = any($1::text[]) and not hidden", [PARTNERS.map((p) => p.entryId).filter(Boolean)]).catch(() => [])).map((r: any) => [r.id, r.updated_at]));
  const partners = PARTNERS.length ? (
    <div className="wrap" style={{ paddingBottom: 0, paddingTop: 8 }}>
      <h3 style={{ margin: "0 0 8px" }}><Ico n="mic" />פודקאסטים שמשתפים איתנו</h3>
      <div style={{ display: "grid", gap: 10 }}>
        {PARTNERS.map((p) => (
          <a key={p.slug} href={`/podcasts/${p.slug}`} className="panel podstrip" style={{ margin: 0 }}>
            {p.entryId && covers.has(p.entryId) && <img src={`/api/img/library/${p.entryId}?v=${covers.get(p.entryId)}`} alt="" />}
            <span className="podtext">
              <b translate="no">{p.name}</b>
              <span className="muted small">מאת {p.by} · פודקאסט לילדים, ופרקים חדשים מתעדכנים לבד</span>
            </span>
            <span className="btn primary small">לעמוד הפודקאסט ←</span>
          </a>
        ))}
      </div>
    </div>
  ) : null;
  return (<><Top name={u?.name} admin={u ? isAdmin(u.email) : false} />{partners}<LibraryView loggedIn={!!u} yoto={u ? await isConnected(u.id) : false} admin={u ? isLibrarian(u.email) : false} /></>);
}
