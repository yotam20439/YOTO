import type { Metadata } from "next";
import { liveInvite, directUpload } from "@/lib/invites";
import InviteRecord from "@/components/InviteRecord";
import Ico from "@/components/Ico";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "הקלטת סיפור – Yoto Studio", description: "מקליטים סיפור או שיר לילדים, ישר מהטלפון.", robots: { index: false, follow: false } };

/** A grandparent's page: no account, just record and send. */
export default async function RecordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await liveInvite(token);
  const first = inv ? String(inv.name || "").split(/\s+/)[0] : "";
  return (
    <>
      <div className="wrap" style={{ maxWidth: 560, paddingTop: 28 }}>
        {!inv ? (
          <div className="panel" style={{ textAlign: "center" }}>
            <h1><Ico n="mic" />הקישור הזה כבר לא פעיל</h1>
            <p className="muted">קישורי הקלטה עובדים שבועיים. בקשו ממי ששלח לכם את הקישור לשלוח קישור חדש.</p>
          </div>
        ) : (
          <InviteRecord token={token} name={first} note={String(inv.note || "")} direct={directUpload()} />
        )}
      </div>
    </>
  );
}
