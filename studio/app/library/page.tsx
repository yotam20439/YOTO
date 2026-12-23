import { currentUser } from "@/lib/auth";
import { isAdmin, isLibrarian } from "@/lib/track";
import { isConnected } from "@/lib/yoto";
import Top from "@/components/Top";
import LibraryView from "@/components/LibraryView";
import Ico from "@/components/Ico";
import { LIVE_PARTNERS as PARTNERS, isNewPartner } from "@/lib/partners";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "ספריית כרטיסים מוכנים – Myostudio" };

export default async function Library() {
  const u = await currentUser().catch(() => null);
  // podcasts whose creators share with the site: one link at the top of the library, to their own page (/podcasts)
  const covers = (await q("select id, updated_at from library where id = any($1::text[]) and not hidden", [PARTNERS.map((p) => p.entryId).filter(Boolean)]).catch(() => [])) as any[];
  const byId = new Map(covers.map((r) => [r.id, r.updated_at]));
  const anyNew = PARTNERS.some((p) => isNewPartner(p));
  const partners = PARTNERS.length ? (
    <div className="wrap" style={{ paddingBottom: 0, paddingTop: 8 }}>
      <a href="/podcasts" className="panel podstrip" style={{ margin: 0 }}>
        <span className="podcovers">
          {PARTNERS.filter((p) => p.entryId && byId.has(p.entryId)).slice(0, 3).map((p) => <img key={p.slug} src={`/api/img/library/${p.entryId}?v=${byId.get(p.entryId!)}`} alt={`כריכה: ${p.name}`} />)}
        </span>
        <span className="podtext">
          <b><Ico n="mic" />יוצרי תוכן מקורי בעברית{anyNew && <span className="newmark">חדש!</span>}</b>
          <span className="muted small">{PARTNERS.length === 1 ? "פודקאסט לילדים" : `${PARTNERS.length} פודקאסטים לילדים`} שהיוצרים שלהם משתפים איתנו, ופרקים חדשים מתעדכנים לבד</span>
        </span>
        <span className="btn primary small">לכל היוצרים ←</span>
      </a>
    </div>
  ) : null;
  // a visitor who isn't signed in sees the whole shelf; adding a card asks them to sign up first
  const visitor = !u ? (
    <div className="wrap" style={{ paddingBottom: 0, paddingTop: 8 }}>
      <div className="note visitornote">
        <b><Ico n="gift" />אפשר להסתכל בלי להירשם</b>
        <span className="small">כדי להוסיף כרטיס לנגן צריך משתמש חינמי וחיבור לחשבון ה-Yoto שלכם (את החיבור אפשר לעשות גם אחר כך).</span>
        <a className="btn primary small" href="/#auth">הרשמה בחינם</a>
      </div>
    </div>
  ) : null;
  return (<><Top name={u?.name} admin={u ? isAdmin(u.email) : false} />{visitor}{partners}<LibraryView loggedIn={!!u} yoto={u ? await isConnected(u.id) : false} admin={u ? isLibrarian(u.email) : false} /></>);
}
