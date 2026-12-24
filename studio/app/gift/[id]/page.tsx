import { currentUser } from "@/lib/auth";
import { isConnected } from "@/lib/yoto";
import { giftFor } from "@/lib/gifts";
import Top from "@/components/Top";
import Auth from "@/components/Auth";
import GiftAccept from "@/components/GiftAccept";

export const dynamic = "force-dynamic";
export const metadata = { title: "שלחו לך כרטיס", robots: { index: false } };

/** 🎁 A card someone sent privately in answer to a request: only the person it was sent to sees it. */
export default async function GiftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await currentUser().catch(() => null);
  if (!u) return (<><Top /><main className="wrap"><h1>🎁 שלחו לך כרטיס</h1><p className="muted">התחברו כדי לראות את הכרטיס ששלחו לכם.</p><Auth next={`/gift/${id}`} /></main></>);
  const g = await giftFor(u.id, id);
  return (
    <>
      <Top name={u.name} />
      <main className="wrap" style={{ maxWidth: 640 }}>
        {!g ? <><h1>הכרטיס לא נמצא</h1><p className="muted">אולי הקישור נשלח למישהו אחר, או שההצעה בוטלה.</p></> : (
          <GiftAccept gift={g} connected={await isConnected(u.id)} />
        )}
      </main>
    </>
  );
}
