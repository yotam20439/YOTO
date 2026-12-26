import type { Metadata } from "next";
import Top from "@/components/Top";
import Ico from "@/components/Ico";
import RadioView from "@/components/RadioView";
import { currentUser } from "@/lib/auth";
import RadioInvite, { RadioFeedback } from "@/components/RadioInvite";
import { radioLive } from "@/lib/radio-live";
import { radioAccess } from "@/lib/radio-test";

export const dynamic = "force-dynamic";
export function generateMetadata(): Metadata {
  const title = "הרדיו לילדים – Myostudio", description = "רדיו לילדים בעברית: סיפורים, שירים וצחוקים, כל היום. גם ביוטו.";
  // its own title in a shared link's preview (otherwise the preview shows the site's general title)
  const og = { title, description, siteName: "Myostudio", locale: "he_IL", type: "website" as const, url: "/radio", images: [{ url: "/og.png", width: 1200, height: 630, alt: "Myostudio" }] };
  return { title, description, openGraph: og, twitter: { card: "summary_large_image", title, description, images: ["/og.png"] }, ...(radioLive() ? {} : { robots: { index: false } }) };
}

export default async function Radio() {
  const u = await currentUser().catch(() => null);
  const { access, text } = await radioAccess(u);
  // still being tried out, and this person may not see it yet: say so plainly (an invited tester who isn't signed in lands here too)
  if (!access) return <div className="wrap"><Top /><div className="panel radiopage" style={{ textAlign: "center" }}>
    <h1><Ico n="headphones" size={34} /> הרדיו לילדים</h1>
    <p className="lead">הרדיו עדיין בבדיקה, ופתוח בינתיים רק למי שהוזמן לנסות אותו.</p>
    {u ? <>
      <p className="muted">ההזמנות יוצאות בהדרגה. כשיגיע תורכם, תופיע לכם הזמנה כאן באתר.</p>
      <p><a className="btn ghost" href="/home">לאתר</a></p>
    </> : <>
      <p className="muted">קיבלתם הזמנה? נכנסים לחשבון, והרדיו מחכה כאן.</p>
      <p><a className="btn primary" href="/?next=/radio#auth">כניסה לחשבון</a></p>
    </>}
  </div></div>;
  if (access === "invited") return <div className="wrap"><Top /><RadioInvite inline text={text || ""} /></div>;
  const trying = access !== "open";
  return <div className="wrap"><Top /><RadioView trying={trying} />{trying && <div className="radiopage"><RadioFeedback tester={access === "tester"} /></div>}</div>;
}
