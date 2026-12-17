import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isConnected } from "@/lib/yoto";
import Top from "@/components/Top";
import Ico from "@/components/Ico";

export const dynamic = "force-dynamic";
export const metadata = { title: "חיבור לחשבון ה-Yoto – Myostudio" };

const safe = (raw?: string) => (raw && /^\/[a-z0-9/_#-]*$/i.test(raw) && !raw.startsWith("//") ? raw : "/home");

/** Right after sign-up: what connecting Yoto does and why, before Yoto's own sign-in page. Skipping is fine. */
export default async function Connect({ searchParams }: { searchParams: Promise<{ back?: string }> }) {
  const back = safe((await searchParams).back);
  const u = await currentUser().catch(() => null);
  if (!u) redirect(`/?next=${encodeURIComponent(back)}`);
  if (await isConnected(u.id).catch(() => false)) redirect(back);
  const later = back === "/home" ? "/library" : back;
  return (
    <>
      <Top name={u.name} />
      <div className="wrap" style={{ maxWidth: 620 }}>
        <div className="panel connectbox">
          <h1><Ico n="link" size={30} />עוד צעד אחד: לחבר את חשבון ה-Yoto</h1>
          <p className="muted">כדי שכרטיס שתבחרו או תיצרו כאן יופיע באפליקציית Yoto ובנגן של הילדים, האתר צריך רשות להוסיף אותו לספרייה שלכם ב-Yoto.</p>
          <ul className="connectlist">
            <li><Ico n="lock" /><span>הכניסה נעשית <b>באתר של Yoto עצמו</b>. אנחנו לא רואים ולא שומרים את הסיסמה שלכם.</span></li>
            <li><Ico n="plus" /><span>האתר רק מוסיף כרטיסים שביקשתם, ומעדכן אותם כשיוצאים פרקים חדשים. הוא לא נוגע בכרטיסים אחרים שלכם.</span></li>
            <li><Ico n="door" /><span>אפשר לנתק בכל רגע, מהחשבון שלכם כאן או מההגדרות של Yoto.</span></li>
          </ul>
          <p className="small muted">Myostudio הוא פרויקט עצמאי שעובד עם Yoto. הוא לא שייך לחברת Yoto.</p>
          <a className="btn primary big" style={{ width: "100%" }} href={`/api/yoto/connect?back=${encodeURIComponent(back)}`}><Ico n="link" />מעבר ל-Yoto וחיבור</a>
          <a className="btn ghost" style={{ width: "100%", marginTop: 10 }} href={later}>דלגו בינתיים, קודם להסתכל באתר</a>
          <p className="small muted" style={{ textAlign: "center", marginTop: 8 }}>אפשר לחבר אחר כך, בכל פעם שתרצו להוסיף כרטיס לנגן.</p>
        </div>
      </div>
    </>
  );
}
