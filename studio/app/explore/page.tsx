import type { Metadata } from "next";
import Top from "@/components/Top";
import Ico from "@/components/Ico";
import { q } from "@/lib/db";

export const revalidate = 1800;
export const metadata: Metadata = {
  title: "כרטיסי Yoto מוכנים: פודקאסטים, שירים וסיפורים לילדים – Yoto Studio",
  description: "ספרייה של כרטיסי Yoto מוכנים, בעברית ובאנגלית: פודקאסטים, סיפורים ושירים לילדים. מוסיפים לנגן בלחיצה, בחינם.",
  alternates: { canonical: "/explore" },
};

const n = (v: any) => { try { return (typeof v === "string" ? JSON.parse(v) : v || []).length; } catch { return 0; } };

/** A public index of the library, for people (and search engines) who aren't signed in. */
export default async function Explore() {
  const rows = await q("select id, title, about, tracks, preview, updated_at from library where not hidden order by pick desc, likes desc, adds desc, created_at desc limit 400").catch(() => []);
  return (
    <>
      <Top />
      <div className="wrap">
        <div className="hero"><h1><Ico n="books" size={40} />כרטיסי Yoto מוכנים</h1>
          <p className="lead">פודקאסטים, סיפורים ושירים לילדים שהורים כבר הפכו לכרטיסי Yoto. בוחרים כרטיס, ומוסיפים אותו לנגן בלחיצה. בחינם.</p>
          <p><a className="btn primary" href="/">יוצרים כרטיס משלכם</a> <a className="btn ghost" href="/guide/podcast-to-yoto">איך הופכים פודקאסט לכרטיס Yoto</a></p></div>
        <div className="gallery libgrid">
          {rows.map((e) => (
            <a key={e.id} href={`/c/${e.id}`} className="exitem">
              <img src={`/api/img/library/${e.id}?v=${e.updated_at}`} alt={e.title} loading="lazy" />
              <b>{e.title}</b>
              <span className="muted small">{((k) => (k === 1 ? "רצועה אחת" : k ? `${k} רצועות` : ""))(n(e.tracks) || n(e.preview))}</span>
            </a>
          ))}
        </div>
      </div>
    </>
  );
}
