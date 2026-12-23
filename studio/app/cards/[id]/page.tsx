import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import Top from "@/components/Top";
import CardEditor from "@/components/CardEditor";

export const metadata = { title: "עריכת כרטיס – Myostudio" };

export const dynamic = "force-dynamic";

export default async function EditCard({ params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  const { id } = await params;
  if (!u) redirect(`/?next=/cards/${id}`);
  return (<><Top name={u.name} admin={isAdmin(u.email)} /><CardEditor id={id} /></>);
}
