import type { Metadata } from "next";
import Top from "@/components/Top";
import Ico from "@/components/Ico";
import SupportButton from "@/components/SupportButton";
import { donateUrl } from "@/lib/support";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "תמיכה באתר – Yoto Studio", description: "Yoto Studio חינמי. מי שרוצה יכול לעזור לכסות את עלויות האחסון וההפעלה." };

/** Why the site asks for (entirely voluntary) support, and the button. */
export default async function Support() {
  const u = await currentUser().catch(() => null);
  const on = !!(await donateUrl());
  return (
    <>
      <Top name={u?.name} />
      <div className="wrap" style={{ maxWidth: 620 }}>
        <div className="hero" style={{ paddingTop: 10 }}>
          <h1><Ico n="heart" size={40} />תמיכה באתר</h1>
          <p className="lead">Yoto Studio חינמי, ונשאר חינמי. אין בו פרסומות, ולא מוכרים לאף אחד את המידע שלכם.</p>
        </div>
        <div className="panel">
          <p>מאחורי האתר יש עלויות שגדלות ככל שיותר משפחות משתמשות בו: שרתים, אחסון של כרטיסי הספרייה, דומיין, והקראה של סיפורים מקוריים.</p>
          <p>אם האתר עוזר לכם ובא לכם לעזור לו להמשיך ולגדול, אפשר להעביר כל סכום, קטן או גדול. <b>זה לגמרי בהתנדבות</b>: האתר נשאר בדיוק אותו דבר גם למי שלא תומך.</p>
          {on ? (
            <div style={{ textAlign: "center", margin: "18px 0 6px" }}><SupportButton big /></div>
          ) : (
            <p className="note"><Ico n="hourglass" />אפשרות התמיכה עוד לא פתוחה. תודה שחשבתם על זה!</p>
          )}
          <p className="muted small" style={{ marginBottom: 0 }}>התשלום נעשה באפליקציית Bit, ואנחנו לא רואים ולא שומרים פרטי תשלום. זו לא תרומה לעמותה ואין עליה קבלה לצורכי מס. התמיכה לא נותנת הטבות או גישה מיוחדת.</p>
        </div>
      </div>
    </>
  );
}
