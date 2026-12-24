import { redirect } from "next/navigation";
import Top from "@/components/Top";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import { isConnected, yotoAccount } from "@/lib/yoto";
import { one } from "@/lib/db";
import AccountView from "@/components/AccountView";
import LevelPanel from "@/components/LevelPanel";
import { userLevel } from "@/lib/levels";

export const metadata = { title: "החשבון שלי – Myostudio" };

export default async function Account() {
  const u = await currentUser().catch(() => null);
  if (!u) redirect("/?next=/account");
  const c = await one(`select (select count(*) from cards c join jobs j on j.id=c.job_id where j.user_id=$1 and c.status='done')::int as cards,
      (select count(*) from library where owner=$1 and not hidden)::int as shared, (select kid_age from users where id=$1) as kid, (select weekly from users where id=$1) as weekly, (select email_ok from users where id=$1) as email_ok`, [u.id]);
  const lv = await userLevel(u.id);
  return (<><Top name={u.name} admin={isAdmin(u.email)} />
    <div className="wrap" style={{ paddingBottom: 0 }}><LevelPanel score={lv.score} shares={lv.shares} founder={isAdmin(u.email)} /></div>
    <AccountView name={u.name} email={u.email} yoto={await isConnected(u.id)} yotoAccount={await yotoAccount(u.id, true).catch(() => null)} cards={c?.cards || 0} shared={c?.shared || 0} kidAge={c?.kid || null} weekly={c?.weekly !== false} emailOk={!!c?.email_ok} /></>);
}
