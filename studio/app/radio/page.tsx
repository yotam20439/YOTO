import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Top from "@/components/Top";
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
  if (!access) notFound();
  if (access === "invited") return <div className="wrap"><Top /><RadioInvite inline text={text || ""} /></div>;
  const trying = access !== "open";
  return <div className="wrap"><Top /><RadioView trying={trying} />{trying && <div className="radiopage"><RadioFeedback tester={access === "tester"} /></div>}</div>;
}
