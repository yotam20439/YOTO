import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import Top from "@/components/Top";
import HomeView from "@/components/HomeView";

export const dynamic = "force-dynamic";

export default async function Home() {
  const u = await currentUser();
  if (!u) redirect("/");
  return (<><Top name={u.name} /><HomeView /></>);
}
