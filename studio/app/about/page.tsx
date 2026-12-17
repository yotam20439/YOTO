import type { Metadata } from "next";
import Top from "@/components/Top";
import Ico from "@/components/Ico";
import { donateUrl } from "@/lib/support";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "מי אני – Myostudio",
  description: "יותם, אבא לשני קטנטנים, בנה את Myostudio כדי להכין כרטיסי Yoto לילדים שלו. האתר חינמי ובלי פרסומות.",
};

/** Who built the site and why, in Yotam's own words (his text of 17 Dec 2026, 22:53 UTC), with a small pixel portrait. */
export default async function About() {
  const pay = await donateUrl();
  return (
    <>
      <Top />
      <div className="wrap" style={{ maxWidth: 680 }}>
        <div className="panel aboutbox">
          <img className="aboutme" src="/about/yotam.png" alt="יותם, בפיקסלים" width={64} height={64} />
          <h1>מי אני</h1>
          <p>היי, אני יותם, אבא לשני קטנטנים שאוהבים להקשיב למוזיקה וסיפורים וממש לא מזמן קנינו להם את הנגן Yoto. מיד התחילו להגיע בקשות לשירים וסיפורים שצריכים למלא את הנגן אבל..רגע מאיפה מתחילים? מה עושים?</p>
          <p>בדיוק בשביל זה בניתי את Myostudio כדי להכין כרטיסי Yoto לילדים שלי, ומהר מאוד הבנתי שעוד הורים רוצים בדיוק את אותו הדבר.</p>
          <p>האתר חינמי, בלי פרסומות, ואף אחד לא מרוויח ממנו חוץ מכם, המשתמשים. אני מממן אותו בעצמי, ומי שרוצה יכול לתמוך בהתנדבות. האתר מכיל גם תוכן מאושר בשיתוף פעולה של יוצרים מקוריים בעברית. Myostudio הוא פרויקט עצמאי שעובד עם Yoto, אך לא שייך לחברת Yoto.</p>
          <p>אם אהבתם והוא עזר גם לכם, יכולים לקנות לי קפה ולתמוך בפעילות שלו</p>
          <p style={{ textAlign: "center", marginTop: 16 }}>
            <a className="btn primary big" href={pay || "/support"} {...(pay ? { target: "_blank", rel: "noopener" } : {})}><Ico n="heart" />לקנות לי קפה</a>
          </p>
          <p className="small" style={{ textAlign: "center" }}><a href="/library">לספרייה ←</a></p>
        </div>
      </div>
    </>
  );
}
