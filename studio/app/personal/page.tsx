import type { Metadata } from "next";
import Top from "@/components/Top";
import Ico from "@/components/Ico";
import Auth from "@/components/Auth";
import PersonalView from "@/components/PersonalView";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "כרטיס אישי – Yoto Studio", description: "סיפור שנכתב במיוחד בשביל הילד/ה שלכם, עם השם שלו/ה, ישר לנגן ה-Yoto. פיילוט." };

/** The personal-card pilot: what it is, the request form, and my requests. */
export default async function Personal() {
  const u = await currentUser().catch(() => null);
  return (
    <>
      <Top name={u?.name} admin={u ? isAdmin(u.email) : false} />
      <div className="wrap" style={{ maxWidth: 680 }}>
        <div className="hero" style={{ paddingTop: 10 }}>
          <h1><Ico n="sparkle" size={40} />כרטיס אישי <span className="pill wait" style={{ fontSize: 14, verticalAlign: "middle" }}>פיילוט</span></h1>
          <p className="lead">סיפור שנכתב במיוחד בשביל הילד/ה שלכם: עם השם שלו/ה, עם הדברים שהוא/היא אוהב/ת, מוקרא ומוכן כרטיס בנגן ה-Yoto שלכם.</p>
        </div>
        {u ? <PersonalView /> : (
          <div className="panel">
            <p>כדי לבקש כרטיס אישי נרשמים בחינם ומחברים את חשבון ה-Yoto.</p>
            <Auth next="/personal" start="signup" />
          </div>
        )}
      </div>
    </>
  );
}
