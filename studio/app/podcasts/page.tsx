import type { Metadata } from "next";
import { currentUser } from "@/lib/auth";
import Top from "@/components/Top";
import Ico from "@/components/Ico";
import PodStrips from "@/components/PodStrips";
import { LIVE_PARTNERS } from "@/lib/partners";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";
const base = () => siteUrl("https://stud-yo.vercel.app");
const desc = "פודקאסטים מקוריים לילדים בעברית, שהיוצרים שלהם משתפים אותם איתנו: כל אחד הוא כרטיס Yoto בחינם, ופרקים חדשים נכנסים אליו לבד.";

export const metadata: Metadata = {
  title: "יוצרי תוכן מקורי בעברית – Myostudio",
  description: desc,
  alternates: { canonical: `${base()}/podcasts` },
  openGraph: { title: "🎧 יוצרי תוכן מקורי בעברית", description: desc, url: `${base()}/podcasts`, siteName: "Myostudio", locale: "he_IL", type: "website", images: [{ url: "/og.png", width: 1200, height: 630 }] },
};

/** All the podcasts whose creators share them with the site, the newest first, each with a link to its own page. */
export default async function Podcasts() {
  const u = await currentUser().catch(() => null);
  return (
    <>
      <Top name={u?.name} />
      <div className="wrap" style={{ maxWidth: 760 }}>
        <div className="hero podhero" style={{ paddingTop: 10, textAlign: "start" }}>
          <p className="muted small" style={{ margin: 0 }}><Ico n="mic" />פודקאסטים לילדים</p>
          <h1 style={{ marginBottom: 4 }}>יוצרי תוכן מקורי בעברית</h1>
          <p className="muted" style={{ marginTop: 0, lineHeight: 1.7 }}>
            היוצרים של הפודקאסטים האלה הסכימו שהם יהיו כאן ככרטיסי Yoto. מוסיפים כרטיס לנגן בלחיצה, בחינם, וכל פרק חדש שהם מעלים נכנס לכרטיס לבד. תודה להם!
          </p>
        </div>
        {LIVE_PARTNERS.length ? <PodStrips partners={LIVE_PARTNERS} about /> : <p className="muted" style={{ textAlign: "center" }}>הפודקאסטים יופיעו כאן בקרוב.</p>}
        <div className="panel small" style={{ marginTop: 20 }}>
          <h2 className="h3" style={{ marginTop: 0 }}><Ico n="mic" />יוצרים פודקאסט או תוכן לילדים?</h2>
          <p style={{ margin: "0 0 10px", lineHeight: 1.7 }}>אשמח שגם התוכן שלכם יהיה כאן, בחינם ועם קרדיט מלא.</p>
          <a className="btn ghost small" href="/creators">ליוצרי תוכן ←</a>
        </div>
        <p className="muted small" style={{ textAlign: "start", marginTop: 24 }}>
          הכרטיסים נמצאים גם ב<a href="/library">ספרייה</a>. האתר לא קשור ל-Yoto Limited.
        </p>
      </div>
    </>
  );
}
