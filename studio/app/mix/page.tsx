import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import Top from "@/components/Top";
import MixView from "@/components/MixView";

export const dynamic = "force-dynamic";
export const metadata = { title: "מיקס – Yoto Studio", robots: { index: false, follow: false } };

/** A new card made of tracks picked from my cards. */
export default async function Mix() {
  const u = await currentUser();
  if (!u) redirect("/?next=/mix");
  return (<><Top name={u.name} admin={isAdmin(u.email)} /><MixView /></>);
}
