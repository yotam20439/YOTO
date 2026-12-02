import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import TopBar from "./TopBar";

/** The header: the logo, and for a signed-in user one menu with everything (it reads who is signed in itself). */
export default async function Top(_props: { name?: string; admin?: boolean } = {}) {
  const u = await currentUser().catch(() => null);
  return <TopBar name={u?.name} seed={u?.id} admin={u ? isAdmin(u.email) : false} />;
}
