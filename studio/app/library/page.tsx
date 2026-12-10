import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin, isLibrarian } from "@/lib/track";
import { isConnected } from "@/lib/yoto";
import Top from "@/components/Top";
import LibraryView from "@/components/LibraryView";
import Ico from "@/components/Ico";
import { PARTNERS } from "@/lib/partners";

export const dynamic = "force-dynamic";
export const metadata = { title: "ספריית כרטיסים מוכנים – Yoto Studio" };

export default async function Library() {
  const u = await currentUser().catch(() => null);
  if (!u) redirect("/?next=/library");
  // podcasts whose creators share with the site: a way to their own pages
  const partners = PARTNERS.length ? (
    <div className="wrap" style={{ paddingBottom: 0, paddingTop: 8 }}>
      <p className="small" style={{ textAlign: "center", margin: 0 }}>
        <Ico n="mic" /><b>פודקאסטים שמשתפים איתנו: </b>
        {PARTNERS.map((p, i) => <span key={p.slug}>{i ? " · " : ""}<a href={`/podcasts/${p.slug}`}>{p.name}</a></span>)}
      </p>
    </div>
  ) : null;
  return (<><Top name={u?.name} admin={u ? isAdmin(u.email) : false} />{partners}<LibraryView loggedIn={!!u} yoto={u ? await isConnected(u.id) : false} admin={u ? isLibrarian(u.email) : false} /></>);
}
