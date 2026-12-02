import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import Top from "@/components/Top";
import Auth from "@/components/Auth";
import { Parade, Px } from "@/components/Doodles";

export const dynamic = "force-dynamic";

export default async function Landing({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const raw = (await searchParams).next || "";
  const next = /^\/[a-z0-9/_-]*$/i.test(raw) && !raw.startsWith("//") ? raw : "/home";
  if (await currentUser()) redirect(next);
  return (
    <>
      <Top />
      <div className="wrap">
        <div className="hero">
          <Parade names={["sheep", "star", "rainbow", "frog", "moon", "bear", "balloon"]} />
          <h1>מדביקים קישור – מקבלים כרטיס Yoto מוכן</h1>
          <p className="muted">פודקאסטים, סיפורים ושירים: אנחנו מורידים, מעלים לחשבון ה-Yoto שלכם, ומציירים אייקון לכל רצועה וכריכה לכרטיס.</p>
        </div>
        <div className="feat">
          <div className="c1"><Px name="singbird" size={44} /><h3>1. מדביקים קישורים</h3><p className="muted small">פודקאסט, עמוד סיפורים, קובץ MP3 או פלייליסט ביוטיוב.</p></div>
          <div className="c2"><Px name="hands" size={44} /><h3>2. בודקים ומאשרים</h3><p className="muted small">רואים את רשימת הרצועות וכמה כרטיסים זה ייתן, ומשנים שמות אם רוצים.</p></div>
          <div className="c3"><Px name="medals" size={44} /><h3>3. הכרטיס מוכן</h3><p className="muted small">עם אייקונים וכריכה, ישר בספרייה שלכם באפליקציית Yoto.</p></div>
        </div>
        <Auth next={next} />
        <a className="sharebox" href="/library" style={{ textDecoration: "none", color: "inherit" }}>
          <div><b>📚 רוצים משהו מוכן?</b><p className="muted small" style={{ margin: "2px 0 0" }}>בספריית הכרטיסים יש כרטיסים שאנשים כבר הכינו. מוסיפים ל-Yoto שלכם בלחיצה.</p></div>
          <span className="btn primary">לספרייה ←</span>
        </a>
      </div>
    </>
  );
}
