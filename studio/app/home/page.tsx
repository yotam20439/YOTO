import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import Top from "@/components/Top";
import HomeView from "@/components/HomeView";
import { isAdmin } from "@/lib/track";
import { MoveCard, MoveStrip } from "@/components/MoveNotice";

export const dynamic = "force-dynamic";

export default async function Home() {
  const u = await currentUser();
  if (!u) redirect("/");
  return (<><MoveStrip /><Top name={u.name} admin={isAdmin(u.email)} /><HomeView moveCard={<MoveCard />} /></>);
}
