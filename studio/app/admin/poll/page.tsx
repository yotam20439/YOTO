import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import Top from "@/components/Top";
import Ico from "@/components/Ico";
import { POLL, pollOpen, results } from "@/lib/poll";

export const dynamic = "force-dynamic";
export const metadata = { title: "תוצאות הסקר – אדמין", robots: { index: false, follow: false } };

const day = (t: number) => new Date(t).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

/** Admin: the home page poll's results, live. */
export default async function PollResults() {
  const u = await currentUser();
  if (!u) redirect("/?next=/admin/poll");
  if (!isAdmin(u.email)) notFound();
  const r = await results();
  return (
    <>
      <Top name={u.name} />
      <div className="wrap admin">
        <p style={{ margin: "0 0 6px" }}><a href="/admin">→ חזרה לאדמין</a></p>
        <h1>תוצאות הסקר 🔒</h1>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>{POLL.question}</h3>
          <p className="small muted">{pollOpen() ? <><Ico n="hourglass" />הסקר פתוח בעמוד הבית עד {day(POLL.until)}</> : <><Ico n="check" />הסקר נסגר ב-{day(POLL.until)}</>} · {r.total} הצבעות (קול אחד לכל משתמש, ואפשר לשנות)</p>
          <div className="pollres">
            {r.options.map((o) => (
              <div key={o.id}>
                <div className="row between"><b><Ico n={o.icon} />{o.label}</b><span><b>{o.pct}%</b> <span className="muted small">({o.n})</span></span></div>
                <div className="bar"><i style={{ width: `${o.pct}%` }} /></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
