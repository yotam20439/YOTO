import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import Top from "@/components/Top";
import Auth from "@/components/Auth";
import { Parade, Px } from "@/components/Doodles";
import { one, q } from "@/lib/db";
import Ico from "@/components/Ico";
import { MoveCard } from "@/components/MoveNotice";

export const dynamic = "force-dynamic";
const js = (v: any) => { try { return typeof v === "string" ? JSON.parse(v) : v; } catch { return null; } };

export default async function Landing({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const raw = (await searchParams).next || "";
  const next = /^\/[a-z0-9/_-]*$/i.test(raw) && !raw.startsWith("//") ? raw : "/home";
  if (await currentUser()) redirect(next);
  // a real count of cards made here, shown once there are enough to mean something
  const made = Number((await one("select count(*)::int as n from cards where status='done'").catch(() => null))?.n || 0);
  // a taste of the library, open to everyone: the cards families add most
  const { hideHebrew, isHebrewContent } = await import("@/lib/region");
  const abroad = await hideHebrew().catch(() => false);
  const shelf = ((await q("select id, title, about, tracks, preview, links, updated_at from library where not hidden order by pick desc, adds desc, likes desc limit 40").catch(() => [])) as any[])
    .filter((e) => !abroad || !isHebrewContent({ title: e.title, tracks: js(e.tracks), preview: js(e.preview) })).slice(0, 8);
  return (
    <>
      <Top />
      <div className="wrap">
        <div className="hero">
          <Parade names={["sheep", "star", "rainbow", "frog", "moon", "bear", "balloon"]} />
          <h1>מדביקים קישור – מקבלים כרטיס Yoto מוכן</h1>
          <p className="muted">פודקאסטים, סיפורים ושירים: אנחנו מורידים, מעלים לחשבון ה-Yoto שלכם, ומציירים אייקון לכל רצועה וכריכה לכרטיס.</p>
          <p style={{ marginTop: 16 }}><a className="btn primary big" href="#auth"><Ico n="sparkle" />מתחילים בחינם</a> <a className="btn ghost big" href="/library"><Ico n="books" />להציץ בספרייה</a></p>
          {made >= 25 && <p className="small muted"><Ico n="headphones" />{`כבר ${made} כרטיסים נוצרו כאן`}</p>}
        </div>
        <MoveCard />
        {shelf.length > 0 && (
          <div className="homeshelf">
            <div className="row between"><h2 style={{ margin: 0 }}><Ico n="books" />כרטיסים מוכנים שמשפחות כבר מוסיפות</h2><a className="small" href="/library">לכל הספרייה ←</a></div>
            <p className="muted small" style={{ margin: "4px 0 10px" }}>אפשר להסתכל בלי להירשם. לחיצה על כרטיס מראה מה יש בו.</p>
            <div className="shelfrow">
              {shelf.map((e) => <a key={e.id} href={`/c/${e.id}`} className="exitem"><img src={`/api/img/library/${e.id}?v=${e.updated_at}`} alt={`כריכה: ${e.title}`} loading="lazy" /><b translate="no">{e.title}</b></a>)}
            </div>
          </div>
        )}
        <div className="feat">
          <div className="c1"><Px name="singbird" size={44} /><h2 className="h3">1. מדביקים קישורים</h2><p className="muted small">פודקאסט, עמוד סיפורים, קובץ MP3 או הקלטה שלכם.</p></div>
          <div className="c2"><Px name="hands" size={44} /><h2 className="h3">2. בודקים ומאשרים</h2><p className="muted small">רואים את רשימת הרצועות וכמה כרטיסים זה ייתן, ומשנים שמות אם רוצים.</p></div>
          <div className="c3"><Px name="medals" size={44} /><h2 className="h3">3. הכרטיס מוכן</h2><p className="muted small">עם אייקונים וכריכה, ישר בספרייה שלכם באפליקציית Yoto.</p></div>
        </div>
        <div id="auth"><Auth next={next} /></div>
        <div className="sharebox">
          <div><b><Ico n="books" />רוצים משהו מוכן?</b><p className="muted small" style={{ margin: "2px 0 0" }}>בספרייה יש כרטיסים שמשפחות כבר הכינו. מסתכלים בלי להירשם, ומוסיפים ל-Yoto שלכם בלחיצה.</p></div>
          <a className="btn primary" href="/library">לספרייה ←</a>
        </div>
      </div>
    </>
  );
}
