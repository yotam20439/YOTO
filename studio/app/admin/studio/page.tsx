import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import Top from "@/components/Top";
import StudioView from "@/components/StudioView";

export const dynamic = "force-dynamic";
export const metadata = { title: "הפקות מקור – Yoto Studio", robots: { index: false, follow: false } };

export default async function Studio() {
  const u = await currentUser();
  if (!u) redirect("/?next=/admin/studio");
  if (!isAdmin(u.email)) notFound();
  return (<><Top name={u.name} /><StudioView /></>);
}
