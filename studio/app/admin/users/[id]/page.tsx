import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import Top from "@/components/Top";
import BlockBtn from "@/components/BlockBtn";
import MessageBox from "@/components/MessageBox";
import RoleSelect from "@/components/RoleSelect";
import ResetLinkButton from "@/components/ResetLinkButton";
import { roleOf } from "@/lib/track";
import { RadioInviteBox } from "@/components/RadioTesters";
import { INVITE_TEXT } from "@/lib/radio-test";
import CopyText from "@/components/CopyText";
import { userReport, summaryText } from "@/lib/userdata";
import { EV_LABEL } from "@/lib/ev-labels";
import { flag, countryName } from "@/lib/flag";

export const dynamic = "force-dynamic";
export const metadata = { title: "משתמש – אדמין", robots: { index: false, follow: false } };

const TZ = "Asia/Jerusalem";
const when = (d: any) => (d ? new Date(d).toLocaleString("he-IL", { timeZone: TZ, day: "numeric", month: "numeric", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");
const yes = (b: any) => (b ? "כן" : "לא");
const ST: Record<string, string> = { done: "מוכן", planned: "מתוכנן", uploading: "בהעלאה", error: "נכשל", review: "מחכה לאישור", empty: "ריק", cancelled: "בוטל", collecting: "אוסף תוכן", queued: "בתור" };
const st = (x: string) => ST[x] || x;

/** 🔒 One user: everything the site keeps about them, what they did, and a file to send them. */
export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await currentUser();
  const { id } = await params;
  if (!me) redirect(`/?next=/admin/users/${id}`);
  if (!isAdmin(me.email)) notFound();
  const r = await userReport(id);
  if (!r) notFound();
  const p = r.profile, s = r.summary;
  const text = summaryText(r);
  const Row = ({ k, v, ltr }: { k: string; v: any; ltr?: boolean }) => <tr><th style={{ width: "34%" }}>{k}</th><td dir={ltr ? "ltr" : undefined} style={ltr ? { textAlign: "right" } : undefined}>{v}</td></tr>;
  return (
    <>
      <Top name={me.name} />
      <div className="wrap admin" style={{ maxWidth: 900 }}>
        <p className="small"><a href="/admin">← לאדמין</a></p>
        <h1 translate="no">{p.country && <span title={countryName(p.country)}>{`${flag(p.country)} `}</span>}{p.name}{!isAdmin(p.email) && <>{" "}<BlockBtn id={p.id} name={p.name} blocked={!!p.blocked} /></>}</h1>
        <p className="muted small" dir="ltr" style={{ textAlign: "right" }}>{p.email}</p>
        <div className="row" style={{ gap: 8, flexWrap: "wrap", margin: "10px 0" }}>
          <a className="btn primary" href={`/api/admin/users/${p.id}/export`}>⬇️ להוריד את כל המידע (JSON)</a>
          <CopyText text={text} label="📋 להעתיק את הסיכום" />
          <ResetLinkButton userId={p.id} name={p.name} email={p.email} />
        </div>
        <p className="muted small">הקובץ מכיל את כל מה שהאתר שומר על המשתמש/ת, ואפשר לשלוח אותו אליו/ה כמו שהוא. סיסמה, מפתחות והרשאות החיבור ל-Yoto לא נכללים בו: הם שמורים מוצפנים או מגובבים, ולא נמסרים לאף אחד.</p>

        <div className="panel">
          <h3>תפקיד באתר</h3>
          <p className="muted small">מנהל/ת ספרייה יכול/ה להסתיר ולהחזיר כרטיסים בספרייה, לסמן גילים, נושאים ובחירות, להוסיף קישורים לספרייה ולטפל בדיווחים מתוך הספרייה. אדמין רואה גם את כל עמוד האדמין.</p>
          <RoleSelect userId={p.id} name={p.name} role={roleOf(p.email)} />
        </div>

        {!isAdmin(p.email) && <div className="panel">
          <h3>הודעה למשתמש/ת</h3>
          <p className="muted small">אזהרה לפני חסימה, או סתם הודעה. מגיעה כהתראה לטלפון (אם הופעלו התראות) ומופיעה באתר עד שלוחצים "הבנתי".</p>
          {r.reportsAboutTheirCards.length > 0 && <p className="small"><b>{`🚩 ${r.reportsAboutTheirCards.length} דיווחים על כרטיסים ששיתף/ה`}</b>{": "}{r.reportsAboutTheirCards.slice(0, 5).map((x: any) => `"${x.title}"${x.reason ? ` (${x.reason})` : ""}`).join(", ")}</p>}
          {r.messagesFromAdmin.length > 0 && <ul className="small replist">{r.messagesFromAdmin.map((m: any, i: number) => <li key={i}>{m.kind === "warning" ? "⚠️ אזהרה" : "✉️ הודעה"} · {when(m.created_at)} · {m.read_at ? `נקרא ${when(m.read_at)}` : "עוד לא נקרא"}<div className="muted" dir="auto" style={{ whiteSpace: "pre-wrap" }}>{m.text}</div></li>)}</ul>}
          <details><summary className="small"><b>לכתוב הודעה</b></summary><MessageBox userId={p.id} name={p.name} /></details>
        </div>}

        {!isAdmin(p.email) && <div className="panel">
          <h3>הרדיו לילדים (בבדיקה)</h3>
          <p className="muted small">רק מי שהוזמן/ה והסכים/ה רואה את הרדיו. כל המוזמנים והפידבק: <a href="/admin/radio/testers">בודקי הרדיו</a>.</p>
          <RadioInviteBox userId={p.id} name={p.name} status={r.radioTest?.status || null} text={INVITE_TEXT} />
        </div>}

        <div className="panel">
          <h3>סיכום</h3>
          <p style={{ whiteSpace: "pre-line", margin: 0 }}>{text}</p>
        </div>

        <div className="kpis">
          <div className="kpi c1"><b>{s.activeDays}</b><span>ימים פעילים</span></div>
          <div className="kpi c2"><b>{s.cardsMade}</b><span>כרטיסים שנוצרו</span></div>
          <div className="kpi c3"><b>{s.linksPasted}</b><span>קישורים שהודבקו</span></div>
          <div className="kpi c4"><b>{s.pageviews}</b><span>צפיות בעמודים</span></div>
        </div>

        <div className="panel">
          <h3>פרטים</h3>
          <table className="tbl"><tbody>
            <Row k="מזהה משתמש" v={<code>{p.id}</code>} ltr />
            <Row k="שם" v={p.name} />
            <Row k="מייל" v={p.email} ltr />
            <Row k="נרשם/ה" v={when(p.created_at)} />
            <Row k="ביקור ראשון / אחרון" v={`${when(s.firstSeen)} / ${when(s.lastSeen)}`} />
            <Row k="מדינה אחרונה" v={p.country ? `${flag(p.country)} ${countryName(p.country)} (${p.country})` : "—"} />
            <Row k="שפת האתר" v={p.lang === "en" ? "אנגלית" : p.lang === "he" ? "עברית" : "—"} />
            <Row k="גיל הילד/ה" v={p.kid_age || "—"} />
            <Row k="חשבון Yoto מחובר" v={yes(p.yoto.linked)} />
            <Row k="התראה על כרטיסים חדשים" v={yes(p.weekly)} />
            <Row k="מכשירים עם התראות" v={r.notifications.devices.length ? r.notifications.devices.map((d: any) => `${d.ua || "מכשיר"} (${when(d.created_at)})`).join(" · ") : "—"} />
            <Row k="תוכנת העזר" v={p.helper_seen ? `נראתה לאחרונה ${when(Number(p.helper_seen))}` : "לא הותקנה"} />
            <Row k="חסום/ה" v={yes(p.blocked)} />
            <Row k="מזהי מכשיר (עוגייה)" v={p.visitorIds.length ? p.visitorIds.map((v: string) => <code key={v} style={{ display: "block" }}>{v}</code>) : "—"} ltr />
          </tbody></table>
        </div>

        <div className="panel">
          <h3>מה עשה/תה</h3>
          {r.activity.byType.length ? <table className="tbl"><thead><tr><th>פעולה</th><th>כמה פעמים</th><th className="hide-m">פעם ראשונה</th><th>פעם אחרונה</th></tr></thead><tbody>
            {r.activity.byType.map((t: any) => <tr key={t.type}><td>{t.label}</td><td>{t.n}</td><td className="hide-m">{when(t.first)}</td><td>{when(t.last)}</td></tr>)}
          </tbody></table> : <p className="muted small">אין פעולות רשומות.</p>}
          {r.activity.pages.length > 0 && <p className="small" style={{ marginTop: 10 }}>{"העמודים שביקר/ה בהם הכי הרבה: "}<span dir="ltr">{r.activity.pages.map((x: any) => `${x.path} (${x.n})`).join(" · ")}</span></p>}
        </div>

        <div className="panel">
          <h3>{`כרטיסים (${r.cards.length})`}</h3>
          {r.cards.length ? <table className="tbl"><thead><tr><th>שם</th><th>מצב</th><th>רצועות</th><th className="hide-m">מתעדכן לבד</th><th>נוצר</th></tr></thead><tbody>
            {r.cards.map((c: any) => <tr key={c.id}><td translate="no">{c.title}</td><td>{st(c.status)}</td><td>{c.tracks}</td><td className="hide-m">{c.follow ? `כן (+${c.follow_added || 0})` : "לא"}</td><td>{when(c.created_at)}</td></tr>)}
          </tbody></table> : <p className="muted small">עוד אין כרטיסים.</p>}
        </div>

        <div className="panel">
          <h3>{`קישורים שהודבקו (${s.linksPasted})`}</h3>
          {r.jobs.length ? r.jobs.map((j: any) => (
            <div key={j.id} style={{ padding: "6px 0", borderBottom: "1px dashed var(--line)" }}>
              <b className="small" translate="no">{j.title || "בלי שם"}</b> <span className="muted small">{`· ${st(j.status)} · ${when(j.created_at)}${j.share ? " · שותף בספרייה" : ""}`}</span>
              {(j.sources || []).map((x: any, i: number) => <div key={i} className="small" dir="ltr" style={{ textAlign: "right", wordBreak: "break-all" }} translate="no">{x.url}{x.error ? <span className="muted">{` – ${x.error}`}</span> : null}</div>)}
            </div>
          )) : <p className="muted small">אין.</p>}
        </div>

        <div className="panel">
          <h3>ספרייה</h3>
          <p className="small"><b>שיתף/ה: </b>{r.library.shared.length ? r.library.shared.map((x: any) => <a key={x.id} href={`/c/${x.id}`} style={{ marginInlineEnd: 10 }} translate="no">{`${x.title}${x.hidden ? " (מוסתר)" : ""} · ${x.adds} הוספות`}</a>) : "—"}</p>
          <p className="small"><b>אהב/ה: </b><span translate="no">{r.library.likes.map((x: any) => x.title || x.entry_id).join(" · ") || "—"}</span></p>
          <p className="small"><b>דיווחים ששלח/ה: </b>{r.library.reports.map((x: any) => `${x.title || x.entry_id}: ${x.reason || ""}`).join(" · ") || "—"}</p>
          <p className="small"><b>בקשות לתוכן: </b>{r.library.requests.map((x: any) => `"${x.text}" (${x.votes} קולות)`).join(" · ") || "—"}</p>
        </div>

        <div className="panel">
          <h3>הקלטות מסבא וסבתא</h3>
          <p className="small">{`קישורי הקלטה: ${r.recordings.invites.length} · הקלטות שהתקבלו: ${r.recordings.recordings.length}`}</p>
          {r.recordings.recordings.map((x: any) => <div key={x.id} className="small" translate="no">{`${x.title}${x.from_name ? ` – ${x.from_name}` : ""} · ${when(x.created_at)} · ${x.status}`}</div>)}
        </div>

        <div className="panel">
          <h3>{`יומן פעולות (${r.activity.recent.length} האחרונות)`}</h3>
          <div style={{ maxHeight: 420, overflow: "auto" }}>
            <table className="tbl"><tbody>
              {r.activity.recent.map((e: any, i: number) => <tr key={i}><td style={{ whiteSpace: "nowrap" }}>{when(e.ts)}</td><td>{EV_LABEL[e.type] || e.type}</td><td dir="ltr" className="small" style={{ textAlign: "right", wordBreak: "break-all" }}>{e.path || ""}</td></tr>)}
            </tbody></table>
          </div>
        </div>
      </div>
    </>
  );
}
