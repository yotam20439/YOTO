import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isConnected } from "@/lib/yoto";
import Top from "@/components/Top";
import NewView from "@/components/NewView";

export const metadata = { title: "כרטיס חדש – Myostudio" };

export const dynamic = "force-dynamic";

export default async function NewPage() {
  const u = await currentUser();
  if (!u) redirect("/");
  return (<><Top name={u.name} /><NewView yoto={await isConnected(u.id)} uid={u.id} local={(await import("@/lib/track")).isOwner(u.email)} /></>);
}
