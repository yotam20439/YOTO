import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin, isLibrarian } from "@/lib/track";
import { isConnected } from "@/lib/yoto";
import Top from "@/components/Top";
import LibraryView from "@/components/LibraryView";
import Ico from "@/components/Ico";
import { LIVE_PARTNERS as PARTNERS } from "@/lib/partners";
import PodStrips from "@/components/PodStrips";

export const dynamic = "force-dynamic";
export const metadata = { title: "ספריית כרטיסים מוכנים – Yoto Studio" };

export default async function Library() {
  const u = await currentUser().catch(() => null);
  if (!u) redirect("/?next=/library");
  // podcasts whose creators share with the site: a strip for each, at the top of the library
  const partners = PARTNERS.length ? (
    <div className="wrap" style={{ paddingBottom: 0, paddingTop: 8 }}>
      <h3 style={{ margin: "0 0 8px", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span><Ico n="mic" />יוצרי תוכן שמשתפים איתנו</span>
        <a href="/podcasts" className="small" style={{ fontWeight: 600, marginInlineStart: "auto" }}>לכל היוצרים ←</a>
      </h3>
      <PodStrips partners={PARTNERS} />
    </div>
  ) : null;
  return (<><Top name={u?.name} admin={u ? isAdmin(u.email) : false} />{partners}<LibraryView loggedIn={!!u} yoto={u ? await isConnected(u.id) : false} admin={u ? isLibrarian(u.email) : false} /></>);
}
