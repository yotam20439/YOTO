import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import Top from "@/components/Top";
import PodcastCoversList from "@/components/PodcastCoversList";

export const dynamic = "force-dynamic";

export default async function PodcastCovers() {
  const u = await currentUser();
  if (!u) redirect("/?next=/podcast-covers");
  return (<><Top name={u.name} admin={isAdmin(u.email)} /><PodcastCoversList /></>);
}
