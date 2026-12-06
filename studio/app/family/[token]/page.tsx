import { currentUser } from "@/lib/auth";
import { inviteInfo, familyOf } from "@/lib/family";
import Top from "@/components/Top";
import Auth from "@/components/Auth";
import FamilyJoin from "@/components/FamilyJoin";
import Ico from "@/components/Ico";

export const dynamic = "force-dynamic";
export const metadata = { title: "הזמנה לחשבון משפחתי – Yoto Studio", robots: { index: false, follow: false } };

/** An invite to someone's family account: sign up or sign in, then join with one tap. */
export default async function FamilyInvite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const i = await inviteInfo(token);
  const u = await currentUser();
  const bad = !i || i.expired || (i.used_by && i.used_by !== u?.id);
  const cur = u ? await familyOf(u.id) : null;
  return (
    <>
      <Top name={u?.name} />
      <div className="wrap" style={{ maxWidth: 560 }}>
        <div className="panel" style={{ textAlign: "center" }}>
          <div style={{ fontSize: 0, marginBottom: 6 }}><Ico n="grandma" size={64} /></div>
          {bad ? <>
            <h1>ההזמנה כבר לא בתוקף</h1>
            <p className="muted">בקשו ממי ששלח לכם אותה קישור חדש. קישור הזמנה עובד פעם אחת, ל-14 יום.</p>
          </> : <>
            <h1 translate="no">{i.owner_name} מזמין/ה אתכם לחשבון המשפחתי</h1>
            <p className="muted">בחשבון משפחתי כל בני המשפחה יוצרים כרטיסים כאן, והכרטיסים עולים ישר לנגן ה-Yoto של המשפחה. לא צריך לחבר Yoto בעצמכם.</p>
            {cur && cur.id !== i.family_id && <p className="note small">כרגע את/ה בחשבון המשפחתי של {cur.ownerName}. הצטרפות כאן תוציא אותך משם.</p>}
            {u ? <FamilyJoin token={token} owner={i.owner_name} already={cur?.id === i.family_id} /> : <>
              <p className="small" style={{ marginTop: 12 }}>כדי להצטרף, נרשמים או נכנסים:</p>
              <Auth next={`/family/${token}`} start="signup" />
            </>}
          </>}
        </div>
      </div>
    </>
  );
}
