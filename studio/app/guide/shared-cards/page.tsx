import type { Metadata } from "next";
import Top from "@/components/Top";
import Ico from "@/components/Ico";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "כרטיסים ששותפו איתכם ב-Yoto – Myostudio",
  description: "מעתיקים לחשבון שלכם כרטיסים שאחרים שיתפו איתכם באפליקציית Yoto, ועורכים אותם כאן.",
};

/** What syncing cards that were shared with you does, and the button that starts it. */
export default async function SharedCardsGuide() {
  const u = await currentUser().catch(() => null);
  return (
    <>
      <Top name={u?.name} />
      <div className="wrap" style={{ maxWidth: 720 }}>
        <div className="hero podhero" style={{ paddingTop: 10, textAlign: "start" }}>
          <h1><Ico n="refresh" size={36} />כרטיסים ששותפו איתכם ב-Yoto</h1>
          <p className="lead">מישהו שלח לכם קישור לכרטיס, והוא מופיע אצלכם באפליקציית Yoto תחת Shared cards? עכשיו אפשר להעתיק אותו לחשבון שלכם ולערוך אותו כאן, כמו כל כרטיס שלכם.</p>
        </div>

        <div className="panel">
          <h2 className="h3" style={{ marginTop: 0 }}><Ico n="bulb" />איך זה עובד</h2>
          <ol style={{ margin: 0, paddingInlineStart: 20, lineHeight: 1.8 }}>
            <li>לוחצים על "לסנכרון מ-Yoto" למטה.</li>
            <li>מסמנים "לכלול גם כרטיסים שאחרים שיתפו איתי ב-Yoto".</li>
            <li>בוחרים את הכרטיסים שרוצים, ולוחצים "לייבא".</li>
            <li>כל כרטיס שבחרתם מועתק לחשבון שלכם ככרטיס חדש. ההעתקה נמשכת כמה דקות ברקע, והכרטיס מופיע ב"הכרטיסים שלי".</li>
          </ol>
        </div>

        <div className="panel">
          <h2 className="h3" style={{ marginTop: 0 }}><Ico n="memo" />מה כדאי לדעת</h2>
          <ul style={{ margin: 0, paddingInlineStart: 20, lineHeight: 1.8 }}>
            <li>הכרטיס המקורי שקיבלתם לא משתנה. ההעתק הוא שלכם: אפשר לשנות בו שם, אייקונים, סדר ורצועות.</li>
            <li>כרטיסים של Yoto עצמה (שנקנו בחנות או חינמיים) לא מופיעים ברשימה ולא מועתקים.</li>
            <li>העתק של כרטיס ששותף איתכם נשאר אצלכם ולא משותף בספרייה של האתר, כי זה תוכן של מישהו אחר.</li>
          </ul>
        </div>

        <p className="note small"><Ico n="warn" />האתר מקפיד לשמור על זכויות יוצרים של התוכן המקורי, אנא הקפידו לא להעלות תכנים המפרים זכויות יוצרים. תוכן שיפר את המדיניות ירד מהאתר.</p>

        <div style={{ textAlign: "center", margin: "20px 0 8px" }}>
          <a className="btn primary big" href={u ? "/home?yimport=1" : "/?next=%2Fhome%3Fyimport%3D1"}><Ico n="refresh" />לסנכרון מ-Yoto</a>
          {!u && <p className="muted small">צריך קודם להיכנס לחשבון ולחבר את Yoto.</p>}
        </div>
      </div>
    </>
  );
}
