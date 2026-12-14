import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import Top from "@/components/Top";
import Auth from "@/components/Auth";
import { Parade, Px } from "@/components/Doodles";
import { one } from "@/lib/db";
import Ico from "@/components/Ico";
import { MoveCard, MoveStrip } from "@/components/MoveNotice";

export const dynamic = "force-dynamic";

export default async function Landing({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const raw = (await searchParams).next || "";
  const next = /^\/[a-z0-9/_-]*$/i.test(raw) && !raw.startsWith("//") ? raw : "/home";
  if (await currentUser()) redirect(next);
  // a real count of cards made here, shown once there are enough to mean something
  const made = Number((await one("select count(*)::int as n from cards where status='done'").catch(() => null))?.n || 0);
  return (
    <>
      <MoveStrip />
      <Top />
      <div className="wrap">
        <div className="hero">
          <Parade names={["sheep", "star", "rainbow", "frog", "moon", "bear", "balloon"]} />
          <h1>מדביקים קישור – מקבלים כרטיס Yoto מוכן</h1>
          <p className="muted">פודקאסטים, סיפורים ושירים: אנחנו מורידים, מעלים לחשבון ה-Yoto שלכם, ומציירים אייקון לכל רצועה וכריכה לכרטיס.</p>
          <p style={{ marginTop: 16 }}><a className="btn primary big" href="#auth"><Ico n="sparkle" />מתחילים בחינם</a></p>
          {made >= 25 && <p className="small muted"><Ico n="headphones" />{`כבר ${made} כרטיסים נוצרו כאן`}</p>}
        </div>
        <MoveCard />
        <div className="feat">
          <div className="c1"><Px name="singbird" size={44} /><h3>1. מדביקים קישורים</h3><p className="muted small">פודקאסט, עמוד סיפורים, קובץ MP3 או הקלטה שלכם.</p></div>
          <div className="c2"><Px name="hands" size={44} /><h3>2. בודקים ומאשרים</h3><p className="muted small">רואים את רשימת הרצועות וכמה כרטיסים זה ייתן, ומשנים שמות אם רוצים.</p></div>
          <div className="c3"><Px name="medals" size={44} /><h3>3. הכרטיס מוכן</h3><p className="muted small">עם אייקונים וכריכה, ישר בספרייה שלכם באפליקציית Yoto.</p></div>
        </div>
        <div id="auth"><Auth next={next} /></div>
        <div className="sharebox">
          <div><b><Ico n="books" />רוצים משהו מוכן?</b><p className="muted small" style={{ margin: "2px 0 0" }}>אחרי ההרשמה מחכה לכם ספריית כרטיסים שחברים כבר הכינו. מוסיפים ל-Yoto שלכם בלחיצה.</p></div>
          <a className="btn primary" href="#auth">להרשמה ↑</a>
        </div>
      </div>
    </>
  );
}
