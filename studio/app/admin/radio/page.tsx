import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import Top from "@/components/Top";
import RadioAdmin from "@/components/RadioAdmin";

export const dynamic = "force-dynamic";
export const metadata = { title: "ניהול הרדיו – Myostudio", robots: { index: false, follow: false } };

export default async function RadioPanel() {
  const u = await currentUser();
  if (!u) redirect("/?next=/admin/radio");
  if (!isAdmin(u.email)) notFound();
  return (<><Top name={u.name} /><RadioAdmin /></>);
}
