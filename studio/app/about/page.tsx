import type { Metadata } from "next";
import Top from "@/components/Top";
import Ico from "@/components/Ico";
import { donateUrl } from "@/lib/support";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "מי אני ולמה בניתי את Myostudio",
  description: "יותם, אבא לשני קטנטנים, בנה את Myostudio כדי להכין כרטיסי Yoto לילדים שלו. האתר חינמי, בלי פרסומות.",
};

/** Who built the site and why, in Yotam's own words (approved by him on 17 Dec 2026), with a small pixel portrait. */
export default async function About() {
  const pay = await donateUrl();
  return (
    <>
      <Top />
      <div className="wrap" style={{ maxWidth: 680 }}>
        <div className="panel aboutbox">
          <img className="aboutme" src="/about/yotam.png" alt="יותם, בפיקסלים" width={64} height={64} />
          <h1>היי, אני יותם</h1>
          <p>היי, אני יותם, אבא לשני קטנטנים שאוהבים להקשיב למוזיקה וסיפורים. בניתי את Myostudio כדי להכין כרטיסי Yoto לילדים שלי, ומהר מאוד הבנתי שעוד הורים רוצים בדיוק את אותו הדבר. האתר חינמי, בלי פרסומות, ואף אחד לא מרוויח ממנו חוץ מכם, המשתמשים. אני מממן אותו בעצמי, ומי שרוצה יכול לתמוך בהתנדבות. תוכן של יוצרים בעברית נכנס רק בהסכמתם ועם קרדיט מלא. Myostudio הוא פרויקט עצמאי שעובד עם Yoto, ולא שייך לחברת Yoto.</p>
          <p>אם אהבתם והוא עזר גם לכם, יכולים לקנות לי קפה ולתמוך בפעילות שלו.</p>
          <p style={{ textAlign: "center", marginTop: 16 }}>
            <a className="btn primary big" href={pay || "/support"} {...(pay ? { target: "_blank", rel: "noopener" } : {})}><Ico n="heart" />לקנות לי קפה</a>
          </p>
          <p className="small" style={{ textAlign: "center" }}><a href="/library">לספרייה ←</a></p>
        </div>
      </div>
    </>
  );
}
