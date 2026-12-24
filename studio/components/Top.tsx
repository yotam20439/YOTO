import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import TopBar from "./TopBar";
import UserNotice from "./UserNotice";

/** The header: the logo, and for a signed-in user one menu with everything (it reads who is signed in itself). */
export default async function Top(_props: { name?: string; admin?: boolean } = {}) {
  const u = await currentUser().catch(() => null);
  const msgs = u ? await (await import("@/lib/moderation")).unreadMessages(u.id).catch(() => []) : [];
  const level = u ? await (await import("@/lib/levels")).userLevel(u.id).catch(() => null) : null;
  const support = !!(await (await import("@/lib/support")).donateUrl());
  return <><TopBar name={u?.name} seed={u?.id} admin={u ? isAdmin(u.email) : false} level={level} support={support} />{msgs.length > 0 && <UserNotice msgs={msgs.map((m: any) => ({ id: Number(m.id), kind: m.kind, text: m.text, entry_id: m.entry_id, entry_title: m.entry_title }))} />}</>;
}
