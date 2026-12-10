import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { one } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { isConnected } from "@/lib/yoto";
import Top from "@/components/Top";
import Auth from "@/components/Auth";
import CardLanding from "@/components/CardLanding";
import { siteUrl } from "@/lib/site";
import { partnerForTitle } from "@/lib/partners";

export const dynamic = "force-dynamic";
const base = () => siteUrl("https://stud-yo.vercel.app");
const parse = (v: any) => (v == null ? [] : typeof v === "string" ? JSON.parse(v) : v) as any[];

async function entry(id: string) {
  return one("select id, title, about, tracks, preview, likes, adds, updated_at from library where id=$1 and not hidden", [id]);
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const e = await entry((await params).id);
  if (!e) return { title: "Yoto Studio" };
  const n = (parse(e.tracks).length || parse(e.preview).length);
  const desc = e.about || `כרטיס Yoto מוכן${n ? ` עם ${n} רצועות` : ""}. מוסיפים אותו לנגן שלכם בלחיצה.`;
  const img = `${base()}/api/og/library/${e.id}?v=${e.updated_at}`;
  return {
    title: `${e.title} – Yoto Studio`, description: desc,
    openGraph: { title: `🎧 ${e.title}`, description: desc, url: `${base()}/c/${e.id}`, siteName: "Yoto Studio", locale: "he_IL", type: "website", images: [{ url: img, width: 1200, height: 630, alt: e.title }] },
    twitter: { card: "summary_large_image", title: e.title, description: desc, images: [img] },
  };
}

export default async function SharedCard({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const e = await entry(id);
  if (!e) notFound();
  const u = await currentUser().catch(() => null);
  const tracks = (parse(e.tracks).length ? parse(e.tracks) : parse(e.preview)).map((t: any) => ({ title: String(t.title || ""), icon: t.icon || null, duration: Number(t.duration || 0) }));
  return (
    <>
      <Top name={u?.name} />
      <CardLanding id={e.id} title={e.title} about={e.about || ""} tracks={tracks} likes={Number(e.likes || 0)} adds={Number(e.adds || 0)} v={Number(e.updated_at || 0)}
        loggedIn={!!u} yoto={u ? await isConnected(u.id) : false} />
      {(() => { const pp = partnerForTitle(e.title); return pp ? <div className="wrap" style={{ paddingTop: 0, textAlign: "center" }}><a className="btn ghost" href={`/podcasts/${pp.slug}`}>{`על הפודקאסט ${pp.name} ←`}</a></div> : null; })()}
      {!u && <div className="wrap" style={{ paddingTop: 0 }}><p className="muted small" style={{ textAlign: "center" }}>נרשמים בחינם, מחברים את חשבון ה-Yoto, והכרטיס אצלכם.</p><Auth next={`/c/${id}`} start="signup" /></div>}
    </>
  );
}
