import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Top from "@/components/Top";
import RadioView from "@/components/RadioView";
import { currentUser } from "@/lib/auth";
import { radioLive, radioOpen } from "@/lib/radio-live";

export const dynamic = "force-dynamic";
export function generateMetadata(): Metadata {
  return { title: "הרדיו לילדים – Myostudio", description: "רדיו לילדים בעברית: סיפורים, שירים וצחוקים, כל היום. גם ביוטו.", ...(radioLive() ? {} : { robots: { index: false } }) };
}

export default async function Radio() {
  const u = await currentUser().catch(() => null);
  if (!radioOpen(u?.email)) notFound();
  return <div className="wrap"><Top /><RadioView /></div>;
}
