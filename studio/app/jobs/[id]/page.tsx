import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import Top from "@/components/Top";
import JobView from "@/components/JobView";

export const metadata = { title: "יצירת כרטיס – Myostudio" };

export const dynamic = "force-dynamic";

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) redirect("/");
  const { id } = await params;
  return (<><Top name={u.name} /><JobView id={id} /></>);
}
