import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { titleOf } from "@/lib/dedupe";
import { track } from "@/lib/track";
import Top from "@/components/Top";
import Auth from "@/components/Auth";
import Ico from "@/components/Ico";

export const dynamic = "force-dynamic";

const clean = (u?: string) => { try { const x = new URL(String(u || "")); return /^https?:$/.test(x.protocol) ? x.toString() : ""; } catch { return ""; } };

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ url?: string }> }): Promise<Metadata> {
  const url = clean((await searchParams).url);
  const t = url ? await titleOf(url).catch(() => "") : "";
  const title = t ? `${t} ב-Yoto: מוסיפים בלחיצה` : "מוסיפים ל-Yoto בלחיצה";
  return { title: `${title} – Yoto Studio`, description: "הופכים את התוכן לכרטיס Yoto בחינם: מדביקים, והכרטיס בנגן תוך דקות.", robots: { index: false },
    openGraph: { title: `🎧 ${title}`, description: "כרטיס Yoto בחינם, בלחיצה. פרקים חדשים מתעדכנים בכרטיס לבד.", siteName: "Yoto Studio", images: [{ url: "/og.png" }] } };
}

/** A creator's "add to Yoto" link: signed in, it opens a new card with the link filled in; otherwise, a short welcome and sign-up. */
export default async function AddPage({ searchParams }: { searchParams: Promise<{ url?: string }> }) {
  const url = clean((await searchParams).url);
  const next = url ? `/new?url=${encodeURIComponent(url)}&from=creator` : "/new";
  const u = await currentUser().catch(() => null);
  await track("creator_visit", { userId: u?.id, meta: { url } }).catch(() => {});
  if (u) redirect(next);
  const t = url ? await titleOf(url).catch(() => "") : "";
  return (
    <>
      <Top />
      <div className="wrap" style={{ maxWidth: 620 }}>
        <div className="panel" style={{ textAlign: "center" }}>
          <h1><Ico n="headphones" size={36} />{t ? <>מוסיפים את <b>{t}</b> ל-Yoto</> : "מוסיפים ל-Yoto בלחיצה"}</h1>
          <p>Yoto Studio הופך פודקאסטים, שירים וסיפורים לכרטיסי Yoto, <b>בחינם</b>. נרשמים, מחברים את חשבון ה-Yoto, והכרטיס מוכן תוך כמה דקות, עם אייקונים וכריכה.</p>
          <p className="muted small">פרקים חדשים? הכרטיס מתעדכן לבד.</p>
        </div>
        <Auth next={next} start="signup" />
      </div>
    </>
  );
}
