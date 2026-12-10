import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { q } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import Top from "@/components/Top";
import Ico from "@/components/Ico";
import { partnerBySlug } from "@/lib/partners";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";
const base = () => siteUrl("https://stud-yo.vercel.app");
const parse = (v: any) => (v == null ? [] : typeof v === "string" ? JSON.parse(v) : v) as any[];

async function cards(match: string) {
  const rows = await q("select id, title, tracks, preview, adds, updated_at from library where not hidden and position($1 in title) > 0 order by title", [match]);
  return rows.map((r: any) => ({ id: r.id, title: r.title, n: (parse(r.tracks).length || parse(r.preview).length), adds: Number(r.adds || 0), v: Number(r.updated_at || 0) }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = partnerBySlug((await params).slug);
  if (!p) return { title: "Yoto Studio" };
  const list = await cards(p.matchSql).catch(() => []);
  const desc = p.about[0];
  return {
    title: `${p.name} – פודקאסט לילדים ב-Yoto Studio`, description: desc,
    alternates: { canonical: `${base()}/podcasts/${p.slug}` },
    openGraph: { title: `🎧 ${p.name}`, description: desc, url: `${base()}/podcasts/${p.slug}`, siteName: "Yoto Studio", locale: "he_IL", type: "website",
      images: list[0] ? [{ url: `${base()}/api/og/library/${list[0].id}?v=${list[0].v}`, width: 1200, height: 630, alt: p.name }] : [] },
  };
}

/** A podcast's own page: about it in the creator's words, a link to their site, and its cards to add. */
export default async function PodcastPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = partnerBySlug((await params).slug);
  if (!p) notFound();
  const [u, list] = await Promise.all([currentUser().catch(() => null), cards(p.matchSql)]);
  return (
    <>
      <Top name={u?.name} />
      <div className="wrap" style={{ maxWidth: 760 }}>
        <div className="hero podhero" style={{ paddingTop: 10, textAlign: "start" }}>
          <p className="muted small" style={{ margin: 0 }}><Ico n="mic" />פודקאסט לילדים</p>
          <h1 translate="no" style={{ marginBottom: 4 }}>{p.name}</h1>
          <p className="muted" style={{ marginTop: 0 }}>מאת {p.by}</p>
        </div>

        <div className="panel">
          <h3 style={{ marginTop: 0 }}><Ico n="books" />על הפודקאסט</h3>
          {p.about.map((t, i) => <p key={i} style={{ lineHeight: 1.7 }}>{t}</p>)}
          <p className="muted small">מתוך האתר של הפודקאסט, באישור היוצרת.</p>
          <a className="btn primary" href={p.site} target="_blank" rel="noopener"><Ico n="link" />{p.siteLabel}</a>
        </div>

        <h2 style={{ textAlign: "start", marginTop: 28 }}>הכרטיסים של הפודקאסט</h2>
        <p className="muted small" style={{ textAlign: "start", marginTop: 0 }}>בוחרים כרטיס ומוסיפים אותו לנגן ה-Yoto בלחיצה, בחינם.</p>
        {list.length ? (
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 16, marginTop: 12 }}>
            {list.map((c) => (
              <a key={c.id} href={`/c/${c.id}?from=podcast`} className="panel" style={{ textAlign: "center", padding: 10, margin: 0, textDecoration: "none", color: "inherit", width: "min(200px, calc(50% - 8px))", boxSizing: "border-box" }}>
                <img src={`/api/img/library/${c.id}?v=${c.v}`} alt={c.title} style={{ width: "100%", borderRadius: 10, aspectRatio: "638 / 1011", objectFit: "cover" }} />
                <b style={{ display: "block", marginTop: 8 }} translate="no">{c.title}</b>
                <span className="muted small">{c.n ? `${c.n} פרקים` : ""}</span>
                <span className="btn primary small" style={{ marginTop: 8, display: "inline-flex" }}><Ico n="plus" />להוספה</span>
              </a>
            ))}
          </div>
        ) : <p className="muted" style={{ textAlign: "center" }}>הכרטיסים יופיעו כאן בקרוב.</p>}

        <p className="muted small" style={{ textAlign: "start", marginTop: 24 }}>
          הכרטיסים נמצאים גם ב<a href="/library">ספרייה</a>. האתר לא קשור ל-Yoto Limited.
        </p>
      </div>
    </>
  );
}
