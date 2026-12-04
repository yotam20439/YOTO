import Top from "@/components/Top";
import { resetUser } from "@/lib/auth";
import ResetForm from "@/components/ResetForm";
import Ico from "@/components/Ico";

export const metadata = { title: "סיסמה חדשה – Yoto Studio" };

export default async function ResetPage() {
  const u = await resetUser();
  return (
    <>
      <Top />
      <div className="wrap" style={{ maxWidth: 520 }}>
        <h1><Ico n="key" />סיסמה חדשה</h1>
        {u ? <ResetForm name={u.name} email={u.email} />
          : <div className="panel"><p>הקישור כבר לא בתוקף (הוא עובד רבע שעה).</p><a className="btn primary" href="/?next=/home">חזרה להתחברות</a></div>}
      </div>
    </>
  );
}
