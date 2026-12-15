import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { one } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { isConnected } from "@/lib/yoto";
import Top from "@/components/Top";
import Auth from "@/components/Auth";
import CardLanding from "@/components/CardLanding";
import Ico from "@/components/Ico";
import { siteUrl } from "@/lib/site";
import { partnerForTitle, partnerByEntry, previewOk } from "@/lib/partners";
import { isLibrarian } from "@/lib/track";
import { hasPreview } from "@/lib/library";

export const dynamic = "force-dynamic";
const base = () => siteUrl("https://stud-yo.vercel.app");
const parse = (v: any) => (v == null ? [] : typeof v === "string" ? JSON.parse(v) : v) as any[];

async function entry(id: string) {
  return one("select id, title, about, tracks, preview, links, (stored is not null and stored::text <> '[]') as has_stored, likes, adds, updated_at from library where id=$1 and not hidden", [id]);
}
/** A draft partner's card (hidden until the creator approves): seen only with the page's preview key, or by the admin. */
async function draftEntry(id: string, preview?: string) {
  const p = partnerByEntry(id);
  if (!p?.draft) return null;
  let ok = await previewOk(p, preview);
  if (!ok) { const u = await currentUser().catch(() => null); ok = !!u && isLibrarian(u.email); }
  if (!ok) return null;
  const e = await one("select id, title, about, tracks, preview, likes, adds, updated_at from library where id=$1", [id]);
  return e ? { e, p, key: (await previewOk(p, preview)) ? preview! : "" } : null;
}

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ preview?: string }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const id = (await params).id;
  const e = await entry(id);
  if (!e) { const d = await draftEntry(id, (await searchParams).preview); return d ? { title: `${d.e.title} (תצוגה מקדימה) – Yoto Studio`, robots: { index: false, follow: false } } : { title: "Yoto Studio" }; }
  const n = (parse(e.tracks).length || parse(e.preview).length);
  const desc = e.about || `כרטיס Yoto מוכן${n ? ` עם ${n} רצועות` : ""}. מוסיפים אותו לנגן שלכם בלחיצה.`;
  const img = `${base()}/api/og/library/${e.id}?v=${e.updated_at}`;
  return {
    title: `${e.title} – Yoto Studio`, description: desc,
    openGraph: { title: `🎧 ${e.title}`, description: desc, url: `${base()}/c/${e.id}`, siteName: "Yoto Studio", locale: "he_IL", type: "website", images: [{ url: img, width: 1200, height: 630, alt: e.title }] },
    twitter: { card: "summary_large_image", title: e.title, description: desc, images: [img] },
  };
}

export default async function SharedCard({ params, searchParams }: Props) {
  const id = (await params).id;
  const draft = (await entry(id)) ? null : await draftEntry(id, (await searchParams).preview);
  const e = draft ? draft.e : await entry(id);
  if (!e) notFound();
  const u = await currentUser().catch(() => null);
  if (draft) {
    const pv = draft.key ? `?preview=${draft.key}` : "";
    const tr = (parse(e.tracks).length ? parse(e.tracks) : parse(e.preview)).map((t: any) => ({ title: String(t.title || ""), icon: t.icon || null, duration: Number(t.duration || 0) }));
    return (
      <>
        <Top name={u?.name} />
        <div className="wrap" style={{ paddingBottom: 0 }}><div className="note small"><Ico n="lock" />תצוגה מקדימה: הכרטיס עוד לא פורסם באתר. אחרי הפרסום אפשר יהיה להוסיף אותו לנגן בלחיצה.</div></div>
        <CardLanding id={e.id} title={e.title} about={e.about || ""} tracks={tr} likes={0} adds={0} v={Number(e.updated_at || 0)} loggedIn={!!u} yoto={false} preview={draft.key} />
        <div className="wrap" style={{ paddingTop: 0, textAlign: "center" }}><a className="btn ghost" href={`/podcasts/${draft.p.slug}${pv}`}>{`על הפודקאסט ${draft.p.name} ←`}</a></div>
      </>
    );
  }
  const tracks = (parse(e.tracks).length ? parse(e.tracks) : parse(e.preview)).map((t: any) => ({ title: String(t.title || ""), icon: t.icon || null, duration: Number(t.duration || 0) }));
  return (
    <>
      <Top name={u?.name} />
      <CardLanding id={e.id} title={e.title} about={e.about || ""} tracks={tracks} likes={Number(e.likes || 0)} adds={Number(e.adds || 0)} v={Number(e.updated_at || 0)}
        loggedIn={!!u} yoto={u ? await isConnected(u.id) : false} listen={!!u && hasPreview({ tracks: parse(e.tracks), links: parse(e.links), hasStored: !!e.has_stored })} />
      {(() => { const pp = partnerForTitle(e.title); return pp ? <div className="wrap" style={{ paddingTop: 0, textAlign: "center" }}><a className="btn ghost" href={`/podcasts/${pp.slug}`}>{`על הפודקאסט ${pp.name} ←`}</a></div> : null; })()}
      {!u && <div className="wrap" style={{ paddingTop: 0 }}><p className="muted small" style={{ textAlign: "center" }}>נרשמים בחינם, מחברים את חשבון ה-Yoto, והכרטיס אצלכם.</p><Auth next={`/c/${id}`} start="signup" /></div>}
    </>
  );
}
