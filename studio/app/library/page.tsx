import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin, isLibrarian } from "@/lib/track";
import { isConnected } from "@/lib/yoto";
import Top from "@/components/Top";
import LibraryView from "@/components/LibraryView";

export const dynamic = "force-dynamic";
export const metadata = { title: "ספריית כרטיסים מוכנים – Yoto Studio" };

export default async function Library() {
  const u = await currentUser().catch(() => null);
  if (!u) redirect("/?next=/library");
  return (<><Top name={u?.name} admin={u ? isAdmin(u.email) : false} /><LibraryView loggedIn={!!u} yoto={u ? await isConnected(u.id) : false} admin={u ? isLibrarian(u.email) : false} /></>);
}
