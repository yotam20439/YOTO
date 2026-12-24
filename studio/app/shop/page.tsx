import { notFound } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import { getShop, CATS } from "@/lib/shop";
import Top from "@/components/Top";
import Ico from "@/components/Ico";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const s = await getShop();
  return { title: "המלצות ל-Yoto – Myostudio", description: "נגנים, כרטיסים ואביזרים ל-Yoto שאנחנו ממליצים עליהם.", robots: s.open ? undefined : { index: false, follow: false } };
}

/** The affiliate page: hidden (404) for everyone but admins until the admin opens it at /admin/shop. */
export default async function ShopPage() {
  const [s, u] = await Promise.all([getShop(), currentUser().catch(() => null)]);
  const admin = !!u && isAdmin(u.email);
  if (!s.open && !admin) notFound();
  const items = s.items.filter((x) => (x.on && x.url) || admin);
  return (
    <>
      <Top name={u?.name} />
      <div className="wrap shop">
        {!s.open && <p className="shopnote" role="status"><Ico n="lock" />העמוד מוסתר: רק אדמינים רואים אותו. פותחים אותו לכולם ב<a href="/admin/shop">ניהול ההמלצות</a>.</p>}
        <h1>המלצות ל-Yoto</h1>
        <p className="lead">נגנים, כרטיסים ואביזרים שאנחנו אוהבים ומשתמשים בהם.</p>
        <p className="small muted shopdisc">חלק מהקישורים בעמוד הם קישורי שותפים: אם קונים דרכם, Myostudio מקבל עמלה קטנה, בלי שום עלות נוספת לכם. ככה האתר נשאר חינמי.</p>
        {!items.length && <div className="panel"><p className="muted" style={{ margin: 0 }}>עוד אין כאן מוצרים.{admin && <> מוסיפים אותם ב<a href="/admin/shop">ניהול ההמלצות</a>.</>}</p></div>}
        {CATS.map((c) => {
          const list = items.filter((x) => x.cat === c.id);
          if (!list.length) return null;
          return (
            <section key={c.id} aria-labelledby={`shop-${c.id}`}>
              <h2 id={`shop-${c.id}`} className="h3">{c.label}</h2>
              <div className="shopgrid">
                {list.map((x) => (
                  <article key={x.id} className={`panel shopitem${x.on && x.url ? "" : " off"}`}>
                    {x.img ? <img src={x.img} alt={x.name} loading="lazy" referrerPolicy="no-referrer" /> : <div className="shopnoimg" aria-hidden="true"><Ico n="headphones" /></div>}
                    <h3>{x.name}</h3>
                    {x.blurb && <p className="small">{x.blurb}</p>}
                    <div className="shopbuy">
                      {x.price && <span className="shopprice">{x.price}</span>}
                      {x.url
                        ? <a className="btn primary small" href={`/go/${x.id}`} target="_blank" rel="sponsored nofollow noopener">{x.store ? `לקנייה ב-${x.store}` : "לקנייה"}<span className="sr-only"> (נפתח בחלון חדש, קישור שותפים)</span></a>
                        : <span className="small muted">חסר קישור</span>}
                    </div>
                    {admin && !(x.on && x.url) && <p className="small muted" style={{ margin: 0 }}>{x.on ? "בלי קישור הוא לא מוצג לאחרים" : "מוסתר: רק אתה רואה אותו"}</p>}
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
