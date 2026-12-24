import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin, roleOf } from "@/lib/track";
import { stats } from "@/lib/stats";
import Top from "@/components/Top";
import { storeStats } from "@/lib/shelf-store";
import StoreRetry from "@/components/StoreRetry";
import Tip from "@/components/Tip";
import Pager from "@/components/Pager";
import LiveNow from "@/components/LiveNow";
import BlockBtn from "@/components/BlockBtn";
import HealthPanel from "@/components/HealthPanel";
import CpuPanel from "@/components/CpuPanel";
import SessionsPanel from "@/components/SessionsPanel";
import RequestsPanel from "@/components/RequestsPanel";
import { flag, countryName } from "@/lib/flag";
import { EV_LABEL } from "@/lib/ev-labels";
import Ico, { IcoText } from "@/components/Ico";
import MailAdmin from "@/components/MailAdmin";
import DonateAdmin from "@/components/DonateAdmin";
import MaintenanceAdmin from "@/components/MaintenanceAdmin";
import PersonalAdmin from "@/components/PersonalAdmin";
import AdminTabs from "@/components/AdminTabs";
import ReportQueue from "@/components/ReportQueue";
import { PendingQueue, SuspectQueue } from "@/components/ReviewQueue";
import { pendingQueue, suspectQueue } from "@/lib/review";
import PostsAdmin from "@/components/PostsAdmin";
import { reportQueue } from "@/lib/moderation";
import { q } from "@/lib/db";
import { SUMMARY_HOURS } from "@/lib/push";

export const dynamic = "force-dynamic";
export const metadata = { title: "אדמין – Myostudio", robots: { index: false, follow: false } };

const LABEL = EV_LABEL;
const TZ = "Asia/Jerusalem";
const n = (v: any) => Number(v || 0);
const when = (d: any) => new Date(d).toLocaleString("he-IL", { timeZone: TZ, day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export default async function Admin({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const u = await currentUser();
  if (!u) redirect("/?next=/admin");
  if (!isAdmin(u.email)) notFound();
  const sp = await searchParams;
  const all = sp.all === "1", views = sp.views === "1";
  const link = (o: { all?: boolean; views?: boolean }) => {
    const p = new URLSearchParams();
    if (o.all ?? all) p.set("all", "1");
    if (o.views ?? views) p.set("views", "1");
    const s = p.toString();
    return "/admin" + (s ? "?" + s : "");
  };

  const S = await stats(all);
  const { kpi, users, back, days, fun, pages, hosts, sources, jobs, errors, failedLinks, stuckJobs, hostOk, lib, favs, loved, libAdds, ret, people } = S;
  const recent = await S.recent(views);
  const st = await storeStats();
  const notes = await q("select title, body, url, sent, at from admin_notes order by at desc limit 25");
  const waiting = notes.filter((r: any) => !r.sent).length;
  const reported = await reportQueue();
  const pending = await pendingQueue();
  const suspects = await suspectQueue();
  const lastScan = Number((await q("select v from kv where k='rights_scan'").catch(() => []))[0]?.v || 0);
  const toCheck = pending.length + reported.length + suspects.length;
  const { SCORE_SQL, SHARES_SQL, levelOf, starsOf, founderLevel } = await import("@/lib/levels");
  const lvOf = new Map((await q(`select u.id, u.email, ${SCORE_SQL} as s, ${SHARES_SQL} as sh from users u where u.id = any($1)`, [people.map((p: any) => p.id)])).map((r: any) => [r.id, { ...(isAdmin(r.email) ? founderLevel(Number(r.s)) : levelOf(Number(r.s))), ...starsOf(Number(r.sh)) }]));
  const { describeAudience } = await import("@/lib/audience");
  const posts = (await q("select id, title, body, icon, url, created_at, audience, in_feed from posts order by created_at desc limit 20"))
    .map((p: any) => ({ ...p, audience: undefined, audience_text: describeAudience(typeof p.audience === "string" ? JSON.parse(p.audience) : p.audience) }));
  const countries = (await q("select country as cc, count(*)::int as n from users where country is not null group by 1 order by 2 desc limit 30")).map((c: any) => ({ ...c, flag: flag(c.cc), name: countryName(c.cc) }));
  const mb = (b: number) => (b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0);

  const maxD = Math.max(1, ...days.map((d) => Math.max(n(d.v), n(d.c))));
  const funnel = [["ביקרו (30 יום)", fun.visit], ["נרשמו", fun.signup], ["חיברו Yoto", fun.yoto], ["הדביקו קישור / הוסיפו", fun.job], ["יצרו כרטיס", fun.card]] as const;
  const top = Math.max(1, n(fun.visit));
  const okRate = pct(n(jobs.done), n(jobs.total));
  const libTotal = n(lib.from_lib) + n(lib.own);

  return (
    <>
      <Top name={u.name} />
      <div className="wrap admin">
        <h1>אדמין 🔒</h1>
        <p className="row" style={{ gap: 8, flexWrap: "wrap", margin: "6px 0 10px" }}>
          <a className="btn ghost small" href="/admin/cards"><Ico n="chest" />כל הכרטיסים של המשתמשים</a>
          <a className="btn ghost small" href="/admin/radio"><Ico n="headphones" />ניהול הרדיו</a>
          <a className="btn ghost small" href="/admin/radio/testers"><Ico n="chat" />בודקי הרדיו</a>
          <a className="btn ghost small" href="/radio"><Ico n="note" />עמוד הרדיו</a>
          <a className="btn ghost small" href="/admin/poll"><Ico n="chat" />תוצאות הסקר</a>
          <a className="btn ghost small" href="/admin/shop"><Ico n="tag" />המלצות ושותפים</a>
          <a className="btn ghost small" href="https://railway.com/project/d40ba487-5504-4701-86db-867eb8ab83bf/service/6326a4d6-1236-4516-843c-4305b1cb6218?environmentId=ec5380db-ccae-4cfc-8b03-1a2af5d6a17a" target="_blank" rel="noreferrer"><Ico n="up" />פרסום לאתר החי (Railway)</a>
        </p>
        <p className="muted small">רק את/ה רואה את העמוד הזה. לכל מי שאינו מנהל הכתובת מחזירה "העמוד לא נמצא".</p>
        <p className="small scope">
          {all ? <><Ico n="eyes" />כולל את הכניסות והכרטיסים שלך. <a href={link({ all: false })}>להוציא אותי מהספירה</a></>
            : <><Ico n="hidden" />בלי הכניסות, הבדיקות והכרטיסים שלך{S.excluded ? "" : " (אין עדיין חשבון מנהל)"}. <a href={link({ all: true })}>לכלול גם אותי</a></>}
          <Tip text="כברירת מחדל העמוד לא סופר את החשבון שלך ואף דפדפן שהתחברת ממנו אי פעם, כדי שהבדיקות שלך לא ינפחו את המספרים." />
        </p>

        <AdminTabs tabs={[
          { id: "overview", label: "סקירה", icon: "sparkle", pane: <>
            <div className="kpis">
          <div className="kpi c1"><Tip text="כמה אנשים שונים פתחו עמוד באתר היום (לפי שעון ישראל). כל דפדפן נספר פעם אחת, כך שמי שנכנס גם מהטלפון וגם מהמחשב נספר פעמיים. בוטים ומנועי חיפוש לא נספרים." /><b>{n(kpi.v1)}</b><span>מבקרים היום</span></div>
          <div className="kpi c2"><Tip text="אנשים שונים שביקרו בשבוע האחרון. מי שחזר כמה פעמים נספר פעם אחת." /><b>{n(kpi.v7)}</b><span>מבקרים ב-7 ימים</span></div>
          <div className="kpi c3"><Tip text="אנשים שונים שביקרו בחודש האחרון. &quot;צפיות&quot; סופר כל פתיחה של עמוד, ו&quot;מהטלפון&quot; אומר כמה מהמבקרים הגיעו מטלפון." /><b>{n(kpi.v30)}</b><span>מבקרים ב-30 יום</span><small>{n(kpi.pv30)} צפיות · {pct(n(kpi.mob30), n(kpi.v30))}% מהטלפון</small></div>
          <div className="kpi c4"><Tip text="כל מי שנרשם לאתר אי פעם. &quot;+ השבוע&quot; הוא כמה נרשמו ב-7 הימים האחרונים." /><b>{n(users.n)}</b><span>משתמשים רשומים</span><small>+{n(users.s7)} השבוע</small></div>
          <div className="kpi c2"><Tip text="מבקרים שנכנסו לאתר ביותר מיום אחד בחודש האחרון, ומתוך כל המבקרים בחודש. &quot;היום&quot;: מי שנכנס היום ונכנס גם ביום קודם. זה המדד שאומר אם אנשים חוזרים בלי שפרסמת משהו חדש." /><b>{n(back.v30)}</b><span>מבקרים חוזרים</span><small>{pct(n(back.v30), n(kpi.v30))}% מהמבקרים · {n(back.today)} היום</small></div>
          <div className="kpi c3"><Tip text="כמה מהמשתמשים הרשומים יצרו לפחות כרטיס אחד. אם האחוז נמוך, אנשים נרשמים ונתקעים לפני הכרטיס הראשון, למשל בחיבור ל-Yoto." /><b>{n(ret.made)}</b><span>יצרו כרטיס</span><small>{pct(n(ret.made), n(users.n))}% מהרשומים</small></div>
          <div className="kpi c1"><Tip text="כרטיסים שסיימו להיווצר בהצלחה ב-Yoto של מישהו, כולל כרטיסים שנוספו מהספרייה, וכמה רצועות יש בהם בסך הכול. זה המדד הכי חשוב: הוא אומר שהאתר באמת עבד בשביל מישהו." /><b>{n(kpi.cards)}</b><span>כרטיסים נוצרו</span><small>{n(kpi.tracks)} רצועות</small></div>
          {st.available && (() => {
            // all the site's files sit in Cloudflare R2 (free up to 10GB); files from before the move may still be
            // in Vercel Blob until they are copied over, and are shown under the number while any are left
            const r2b = st.r2All?.bytes ?? st.used;
            const left = st.total?.bytes ?? 0;
            const r2p = Math.round((r2b / (10 * 1024 ** 3)) * 100);
            return (
              <div className={`kpi ${r2p >= 90 ? "c4" : r2p >= 70 ? "c3" : "c2"}`}><Tip text="כל הקבצים של האתר נשמרים ב-Cloudflare R2: העותקים של כרטיסי הספרייה, קבצים שמשפחות מעלות, הקלטות מקישורי הזמנה, הסטודיו והגיבויים. חינם עד 10GB. הצבע: ירוק עד 70%, צהוב עד 90%, ואז אדום." />
                <b>{r2b >= 1000 * 1024 ** 2 ? `${(r2b / 1024 ** 3).toFixed(2)}GB` : `${mb(r2b)}MB`}</b><span>{"אחסון ב-Cloudflare\u00a0R2"}</span>
                <small>{`${r2p}% מה-10GB החינמיים`}</small>
                <small>{`כרטיסי ספרייה: ${mb(st.used)}MB`}</small>
                {left > 0 && <small>{`עוד ${mb(left)}MB קבצים ישנים ב-Vercel, עוברים ל-R2 לבד`}</small>}
                <i className="meter"><i style={{ width: `${Math.min(100, r2p)}%` }} /></i>
              </div>
            );
          })()}
        </div>
            <RequestsPanel />
            <SessionsPanel />
            <CpuPanel />
            <LiveNow />
            <div className="grid2">
<div className="panel">
            <h3>מבקרים וכרטיסים ב-14 הימים האחרונים<Tip text="לכל יום שתי עמודות: מבקרים שונים (סגול) וכרטיסים שנוצרו (ירוק). מעבר עם העכבר על יום מראה את המספרים. קפיצה ביום מסוים היא בדרך כלל אחרי ששלחת למישהו קישור." /></h3>
            <div className="bars">
              {days.map((d) => (
                <div key={d.day} className="bcol" title={`${d.day}: ${n(d.v)} מבקרים, ${n(d.c)} כרטיסים`}>
                  <span className="bn">{n(d.v) || ""}</span>
                  <div className="bpair">
                    <i style={{ height: `${(n(d.v) / maxD) * 100}%` }} />
                    <i className="bc" style={{ height: `${(n(d.c) / maxD) * 100}%` }} />
                  </div>
                  <span className="bd">{d.day}</span>
                </div>
              ))}
            </div>
            <p className="small muted legend"><i className="lg v" /> מבקרים <i className="lg c" /> כרטיסים</p>
          </div>
<div className="panel">
            <h3>משפך<Tip text="השורה הראשונה היא כל מי שביקר ב-30 יום. מהשורה השנייה והלאה עוקבים אחרי אותם אנשים בלבד: מי שנרשם ב-30 הימים האחרונים, וכמה מהם הגיעו לכל שלב. השלב שבו המספר נופל הכי חזק הוא המקום שכדאי לשפר. למשל, הרבה נרשמו ומעט חיברו Yoto אומר שהחיבור מבלבל." /></h3>
            {funnel.map(([label, v], i) => (
              <div key={label} className="frow">
                <span>{label}</span>
                <div className="bar"><i style={{ width: `${(n(v) / top) * 100}%` }} /></div>
                <b>{n(v)}{i > 1 && n(fun.signup) ? <small className="muted"> ({pct(n(v), n(fun.signup))}%)</small> : null}</b>
              </div>
            ))}
          </div>
</div>
          </> },
          { id: "posts", label: "פרסומים", icon: "bell", pane: <div className="panel">
            <h3><Ico n="bell" />הודעה לכל המשתמשים<Tip text="פרסום שמופיע ראשון בערמת &quot;מה חדש&quot; בעמוד הבית של כולם, 30 יום או עד שכל אחד מעיף אותו. אפשר לשלוח אותו גם כהתראה לטלפון." /></h3>
            <PostsAdmin posts={JSON.parse(JSON.stringify(posts))} countries={countries} />
          </div> },
          { id: "review", label: "לבדיקה", icon: "flag", badge: toCheck || undefined, pane: <>
            <div className="panel reviewsec" id="pending">
              <h3><Ico n="hourglass" />מחכים לאישור לספרייה{pending.length ? ` (${pending.length})` : ""}<Tip text="כרטיסים שמשתמשים שיתפו בספרייה. אף אחד אחר לא רואה אותם עד שתאשר. אותה החלטה אפשר לקבל גם בספרייה עצמה. כרטיס שנראה חשוד בהפרת זכויות יוצרים מסומן כאן עם הסיבות." /></h3>
              <PendingQueue rows={JSON.parse(JSON.stringify(pending))} />
            </div>
            <div className="panel reviewsec" id="suspect">
              <h3><Ico n="warn" />חשודים בהפרת זכויות יוצרים{suspects.length ? ` (${suspects.length})` : ""}<Tip text="כרטיסים שהסריקה היומית מצאה בהם סימנים לתוכן שאינו של המשתמש: שירות בתשלום, שם מסחרי, הקלטה מסחרית או תוכן שבעלי הזכויות ביקשו להוריד. &quot;תקין&quot; מסמן שבדקת, והכרטיס לא יסומן שוב מאותן סיבות." /></h3>
              <SuspectQueue rows={JSON.parse(JSON.stringify(suspects))} lastScan={lastScan} />
            </div>
            <div className="panel reviewsec" id="reports">
              <h3><Ico n="flag" />כרטיסים שדווחו{reported.length ? ` (${reported.length})` : ""}<Tip text="כרטיסים מהספרייה שמישהו דיווח עליהם. אחרי 3 דיווחים מאנשים שונים הכרטיס מוסתר מעצמו עד שתחליט. אפשר להחזיר אותו, להוריד אותו, להוריד ולשלוח ליוצר אזהרה (התראה לטלפון והודעה באתר עד שלוחץ &quot;הבנתי&quot;), או לחסום." /></h3>
              <ReportQueue rows={JSON.parse(JSON.stringify(reported))} />
            </div>
          </> },
          { id: "issues", label: "תקלות", icon: "warn", badge: waiting || undefined, pane: <>
            <div className="panel" id="notes">
          <h3><Ico n="bell" />התראות<Tip text={`התראות האדמין לא נשלחות מיד: הן נאספות ונשלחות לטלפון כסיכום אחד ${SUMMARY_HOURS.map((h) => h + ":00").join(", ")}. כאן רואים את כולן, גם את אלה שעוד מחכות לסיכום הבא.`} /></h3>
          {notes.length ? <table className="tbl"><tbody>{notes.map((r, i) => (
            <tr key={i}><td className="small muted" style={{ whiteSpace: "nowrap" }}>{when(r.at)}</td><td><b dir="auto"><IcoText t={r.title} /></b>{r.body ? <div className="small muted" dir="auto">{r.body}</div> : null}</td><td className="small muted">{r.sent ? "נשלח" : "בסיכום הבא"}</td></tr>
          ))}</tbody></table> : <p className="muted small">אין התראות.</p>}
        </div>
            <HealthPanel />
            <div className="grid2">
<div className="panel">
            <h3>מה לא עבד (30 יום)<Tip text="כל הניסיונות ליצור כרטיס בחודש האחרון, חוץ משלך. &quot;בלי קבצים&quot; הם קישורים שלא נמצא בהם שמע. &quot;נתקעו&quot; הם יצירות שלא התקדמו שעתיים. למטה השגיאות הנפוצות ובאילו אתרים הן קרו: משם כדאי להתחיל לתקן." /></h3>
            <div className="kpis mini">
              <div className="kpi c2"><b>{okRate}%</b><span>הצליחו</span><small>{n(jobs.done)} מתוך {n(jobs.total)}</small></div>
              <div className="kpi c3"><b>{n(jobs.empty)}</b><span>בלי קבצים</span></div>
              <div className="kpi c4"><b>{n(jobs.stuck)}</b><span>נתקעו</span></div>
              <div className="kpi c4"><b>{n(jobs.item_err)}</b><span>רצועות שנכשלו</span></div>
            </div>
            <h4 style={{ margin: "14px 0 6px" }}>איפה כל ניסיון נגמר<Tip text="כל קישור שהודבק נספר פעם אחת, לפי המקום שבו הוא עומד עכשיו. &quot;עצרו בבחירת רצועות&quot; ו&quot;לא חיברו Yoto&quot; הם אנשים שלא סיימו, לא תקלה. &quot;הצלחה טכנית&quot; סופרת רק את מה שהגיע לשלב שבו האתר עובד לבד." /></h4>
            {(() => {
              const t = n(jobs.total) || 1, partial = Math.max(n(jobs.done_partial), n(jobs.done_card_err));
              const rows: [string, number, string][] = [
                ["✅ הצליחו במלואם", n(jobs.done) - partial, "ok"],
                ["🟡 הצליחו, חלק מהרצועות לא עלו", partial, "run"],
                ["⏸️ עצרו בבחירת רצועות", n(jobs.review), "wait"],
                ["🔌 לא חיברו Yoto", n(jobs.needs_yoto), "wait"],
                ["🔍 לא נמצא שמע בקישור", n(jobs.empty), "bad"],
                ["⏳ נתקעו", n(jobs.stuck), "bad"],
                ["▶️ מחכים לעוזר יוטיוב במחשב", n(jobs.helper_wait), "wait"],
                ["🔄 עדיין רצים", n(jobs.running), "run"],
              ];
              const tech = n(jobs.done) + n(jobs.empty) + n(jobs.stuck);
              return <>
                {rows.filter((r) => r[1] > 0).map(([l, v]) => <div className="frow" key={l}><span>{l}</span><div className="bar"><i style={{ width: `${(v / t) * 100}%` }} /></div><b>{v} <small className="muted">({pct(v, t)}%)</small></b></div>)}
                <p className="small" style={{ marginTop: 8 }}>הצלחה טכנית (מתוך מה שהאתר טיפל בו לבד): <b>{pct(n(jobs.done), tech)}%</b> · השלימו את התהליך: <b>{okRate}%</b></p>
              </>;
            })()}
            {errors.length ? <table className="tbl"><thead><tr><th>שגיאה</th><th>פעמים</th><th>איפה</th></tr></thead>
              <tbody>{errors.map((e, i) => <tr key={i}><td dir="auto" className="small">{e.msg}</td><td>{n(e.n)}</td><td dir="ltr" className="small">{(e.hosts || []).filter(Boolean).join(", ")}</td></tr>)}</tbody></table>
              : <p className="muted small"><Ico n="party" />אין שגיאות בחודש האחרון.</p>}
            {failedLinks.length > 0 && <details style={{ marginTop: 12 }}><summary className="small"><b><Ico n="link" />הקישורים שנכשלו ({failedLinks.length})</b></summary>
              <table className="tbl"><tbody>{failedLinks.map((f: any, i: number) => <tr key={i}><td className="small">
                <a href={f.url} target="_blank" rel="noreferrer" dir="ltr" style={{ wordBreak: "break-all" }}>{String(f.url).slice(0, 110)}</a>
                <div className="muted">{f.at} · {f.name || "?"} · {String(f.error || "").slice(0, 90)}</div></td></tr>)}</tbody></table></details>}
            {stuckJobs.length > 0 && <details style={{ marginTop: 8 }}><summary className="small"><b><Ico n="hourglass" />הניסיונות שנתקעו ({stuckJobs.length})</b></summary>
              <table className="tbl"><tbody>{stuckJobs.map((j: any) => <tr key={j.id}><td className="small">
                <b>{j.status}</b> · {j.at} · {j.name || "?"} · {j.n} רצועות ({j.item_states || "—"})
                <div dir="ltr" className="muted" style={{ wordBreak: "break-all" }}>{String(j.urls || "").slice(0, 140)}</div>
                {j.err && <div className="muted">{String(j.err).slice(0, 100)}</div>}</td></tr>)}</tbody></table></details>}
          </div>
<div className="panel">
            <h3>הצלחה לפי מקור התוכן<Tip text="לכל אתר: כמה רצועות עלו בהצלחה וכמה נכשלו, ב-30 יום. אתר עם הרבה כישלונות כנראה שינה משהו, או חוסם הורדות." /></h3>
            {hostOk.length ? <table className="tbl"><thead><tr><th>מקור</th><th>עלו</th><th>נכשלו</th><th>הצלחה</th></tr></thead>
              <tbody>{hostOk.map((h) => <tr key={h.host || "?"}><td dir="auto">{h.host || "?"}</td><td>{n(h.ok)}</td><td>{n(h.bad)}</td><td><span className={`pill ${pct(n(h.ok), n(h.ok) + n(h.bad)) >= 90 ? "ok" : pct(n(h.ok), n(h.ok) + n(h.bad)) >= 60 ? "run" : "bad"}`}>{pct(n(h.ok), n(h.ok) + n(h.bad))}%</span></td></tr>)}</tbody></table>
              : <p className="muted small">עוד אין נתונים.</p>}
            <h3 style={{ marginTop: 18 }}>מאיפה מביאים תוכן<Tip text="מאילו אתרים הגיעו הקישורים שאנשים הדביקו בחודש האחרון. זה עוזר לדעת אילו מקורות כדאי לשפר או להוסיף לספרייה." /></h3>
            {hosts.length ? <table className="tbl"><thead><tr><th>אתר</th><th>פעמים</th></tr></thead>
              <tbody>{hosts.map((h) => <tr key={h.host}><td dir="ltr">{h.host}</td><td>{n(h.n)}</td></tr>)}</tbody></table>
              : <p className="muted small">עוד אין נתונים.</p>}
          </div>
</div>
          </> },
          { id: "users", label: "משתמשים", icon: "user", pane: <>
            <div className="panel users">
          <h3>משתמשים ואיפה כל אחד עומד<Tip text="המשתמשים לפי מי שהיה פעיל לאחרונה, 10 בכל עמוד, ולכל אחד השלב האחרון שהגיע אליו. 🙋 ו-🔗 הם אנשים שנתקעו בהתחלה, ❌ ו-🧊 הם מי שניסו ולא הצליחו. כל אלה הם אנשים ששווה לשלוח להם הודעה ולשאול מה קרה." /></h3>
          <Pager head={<thead><tr><th>שם</th><th className="hide-m">מייל</th><th className="hide-m">הצטרף/ה</th><th>נראה/תה לאחרונה</th><th>איפה עומד/ת</th><th></th></tr></thead>}
            empty={<p className="muted small">עוד אין משתמשים.</p>}
            rows={people.map((p) => (
              <tr key={p.email}><td title={p.email}>{p.country && <span title={countryName(p.country)} style={{ marginInlineEnd: 6 }}>{`${flag(p.country)}\u00a0`}</span>}<a href={`/admin/users/${p.id}`}>{p.name}</a>{lvOf.get(p.id) && <span title={`${lvOf.get(p.id)!.name} · ${lvOf.get(p.id)!.score} נקודות`} style={{ marginInlineStart: 6 }}><Ico n={lvOf.get(p.id)!.icon} />{"★".repeat(lvOf.get(p.id)!.stars)}</span>}{roleOf(p.email) && roleOf(p.email) !== "owner" && <span className="pill" style={{ marginInlineStart: 6 }}>{roleOf(p.email) === "admin" ? "אדמין" : "מנהל/ת ספרייה"}</span>}</td><td dir="ltr" className="hide-m">{p.email}</td><td className="hide-m">{when(p.created_at)}</td><td>{p.seen ? when(p.seen) : "—"}</td>
                <td><span className={`pill ${p.stage.tone} stage`} title={p.stage.label}>{p.stage.label}</span></td>
                <td>{!isAdmin(p.email) && <BlockBtn id={p.id} name={p.name} blocked={!!p.blocked} />}</td></tr>
            ))} />
        </div>
            <div className="panel">
          <h3>פעילות אחרונה<Tip text="200 הפעולות האחרונות באתר, 10 בכל עמוד, מהחדשה לישנה. כברירת מחדל בלי צפיות בעמודים, כדי שיראו רק פעולות אמיתיות. &quot;אורח/ת&quot; עם קוד הוא מבקר שלא נרשם; אותו קוד הוא אותו דפדפן." /></h3>
          <p className="small"><a href={link({ views: !views })}>{views ? "להסתיר צפיות בעמודים" : "להציג גם צפיות בעמודים"}</a></p>
          <Pager kind="list" empty={<p className="muted small">עוד אין פעילות.</p>}
            rows={recent.map((e, i) => (
              <li key={i}>
                <span className="t">{when(e.ts)}</span>
                <span className={`pill ${e.type === "card_done" ? "ok" : e.type === "pageview" ? "" : "run"}`}>{LABEL[e.type] || e.type}</span>
                <span>{e.name || `אורח/ת ${String(e.visitor || "").slice(0, 4)}`}</span>
                <span className="muted small" dir="auto">
                  {e.type === "pageview" ? `${e.path}${e.meta?.from || e.meta?.ref ? ` ← ${e.meta.from || (() => { try { return new URL(e.meta.ref).hostname; } catch { return ""; } })()}` : ""}`
                    : e.meta?.title || (e.meta?.hosts || []).join(", ") || (e.meta?.cards ? `${e.meta.cards} כרטיסים, ${e.meta.tracks} רצועות` : "")}
                </span>
              </li>
            ))} />
        </div>
          </> },
          { id: "growth", label: "צמיחה", icon: "flag", pane: <>
            <MaintenanceAdmin />
            <PersonalAdmin />
            <MailAdmin />
            <DonateAdmin />
            <div className="grid2">
<div className="panel">
            <h3>מאיפה מגיעים המבקרים (30 יום)<Tip text="כל מבקר משויך למקום שממנו הגיע בפעם הראשונה. וואטסאפ ואפליקציות רבות לא מעבירות את המקור, ולכן הן נופלות ל&quot;ישיר / לא ידוע&quot;. כדי לדעת בדיוק, שלח קישור מתויג, למשל myostudio.net/?from=linkedin או ?from=whatsapp." /></h3>
            <table className="tbl"><thead><tr><th>מקור</th><th>מבקרים</th><th>נרשמו</th><th>יצרו כרטיס</th></tr></thead>
              <tbody>{sources.map((s) => <tr key={s.name}><td dir="auto">{s.name}</td><td>{s.v}</td><td>{s.s}</td><td>{s.c}</td></tr>)}</tbody></table>
            {!sources.length && <p className="muted small">עוד אין נתונים.</p>}
            <p className="small muted">טיפ: בפוסט בלינקדאין שים את הקישור עם <b dir="ltr">?from=linkedin</b>, ובוואטסאפ עם <b dir="ltr">?from=whatsapp</b>.</p>
          </div>
<div className="panel">
            <h3>עמודים פופולריים (30 יום)<Tip text="העמודים שנפתחו הכי הרבה בחודש האחרון. צפיות הן כל הפתיחות, מבקרים הם אנשים שונים." /></h3>
            <table className="tbl"><thead><tr><th>עמוד</th><th>צפיות</th><th>מבקרים</th></tr></thead>
              <tbody>{pages.map((p) => <tr key={p.path}><td dir="ltr">{p.path}</td><td>{n(p.n)}</td><td>{n(p.v)}</td></tr>)}</tbody></table>
          </div>
</div>
            <div className="panel">
            <h3>הספרייה<Tip text="כמה מהכרטיסים שנוצרו הגיעו מהספרייה, לעומת כרטיסים שאנשים בנו לבד מקישורים. אם הספרייה מביאה חלק גדול מהכרטיסים, היא שווה את המקום באחסון." /></h3>
            <div className="frow"><span>מהספרייה</span><div className="bar"><i style={{ width: `${pct(n(lib.from_lib), libTotal)}%` }} /></div><b>{n(lib.from_lib)}</b></div>
            <div className="frow"><span>בנו לבד</span><div className="bar"><i style={{ width: `${pct(n(lib.own), libTotal)}%` }} /></div><b>{n(lib.own)}</b></div>
            <p className="small">{n(libAdds.m)} הוספות מהספרייה ב-30 יום ({n(libAdds.all)} בסך הכול)</p>
            {favs.length ? <><p className="small"><b>הכי פופולריים:</b></p>
              <ol className="small favs">{favs.map((f, i) => <li key={i}>{f.title} <span className="muted">({n(f.n)})</span></li>)}</ol></>
              : <p className="muted small">עוד אף אחד לא הוסיף מהספרייה.</p>}
            {loved.length > 0 && <><p className="small"><b><Ico n="heart" />הכי אהובים:</b></p>
              <ol className="small favs">{loved.map((f, i) => <li key={i}>{f.title} <span className="muted">({n(f.likes)} <Ico n="heart" />)</span></li>)}</ol></>}
            <h3 style={{ marginTop: 18 }}>חוזרים או חד-פעמיים<Tip text="&quot;יצרו שוב&quot; הם מי שיצרו כרטיסים ביותר משבוע אחד: הם משתמשים באתר באמת, לא רק ניסו. &quot;חזרו לאתר&quot; הם מי שנכנסו מחוברים ביותר מיום אחד." /></h3>
            <div className="kpis mini">
              <div className="kpi c1"><b>{n(ret.made)}</b><span>יצרו כרטיס</span></div>
              <div className="kpi c2"><b>{n(ret.again)}</b><span>יצרו שוב</span><small>{pct(n(ret.again), n(ret.made))}% מהם</small></div>
              <div className="kpi c3"><b>{n(ret.back_days)}</b><span>חזרו לאתר</span><small>ביותר מיום אחד</small></div>
            </div>
          </div>
          </> },
          { id: "storage", label: "אחסון", icon: "save", pane: <>
            <div className="panel">
            <h3>אחסון כרטיסי הספרייה<Tip text="כרטיסים בספרייה נשמרים כאן פעם אחת, וכשחבר מוסיף כרטיס הוא מקבל את העותק מכאן. &quot;לא נכנסו&quot; הם כרטיסים שאין להם מקום, ואותם חברים מקבלים בהעתקה ישירה מה-Yoto שלך. &quot;נכשלו&quot; אפשר לנסות שוב בכפתור למטה." /></h3>
            {!st.available ? <p className="muted small">האחסון לא מחובר לפרויקט.</p> : <>
              {st.r2 ? <p className="small">{st.r2.error ? <><Ico n="warn" />{`Cloudflare R2 מוגדר אבל לא עובד: ${st.r2.error}`}</> : <><Ico n="cloud" />{`עותקי הספרייה נשמרים ב-Cloudflare R2 (עד ${mb(st.budget)}MB). ${st.r2.waiting ? `${st.r2.waiting} כרטיסים עוד עוברים מ-Vercel, ` : ""}${st.r2.moved} כרטיסים כבר שם.`}</>}</p>
                : <p className="small muted">מכל ה-1GB, עד {mb(st.budget)}MB לכרטיסי הספרייה; השאר נשאר פנוי לקבצים שחברים מעלים מהטלפון.</p>}
              <div className="frow"><span>ספרייה: {mb(st.used)}MB מתוך {mb(st.budget)}MB</span><div className="bar"><i style={{ width: `${Math.min(100, (st.used / st.budget) * 100)}%` }} /></div><b>{Math.round((st.used / st.budget) * 100)}%</b></div>
              {st.total && <div className="frow"><span>כל האחסון: {mb(st.total.bytes)}MB מתוך 1GB</span><div className="bar"><i style={{ width: `${Math.min(100, (st.total.bytes / st.limit) * 100)}%` }} /></div><b>{st.total.files} קבצים</b></div>}
              {st.total?.folders && <p className="small" style={{ margin: "6px 0" }}>{"מה תופס מקום: "}{Object.entries(st.total.folders).sort((a: any, b: any) => b[1].bytes - a[1].bytes).map(([f, v]: any) => `${({ library: "📚 עותקי ספרייה", u: "📤 קבצים שמשתמשים מעלים", inv: "👵 הקלטות סבא וסבתא", uploads: "📤 העלאות בתהליך", backups: "💾 גיבויים", originals: "🎙️ הפקות מקור", studio: "🎵 רקעים וקבצי סטודיו" } as Record<string, string>)[f] || f} ${mb(v.bytes)}MB`).join(" · ")}</p>}
              <p className="small"><Ico n="check" />שמורים: {st.by.saved?.n || 0} · ⏳ בתור: {(st.by.pending?.n || 0) + (st.by.saving?.n || 0)} · 📦 לא נכנסו: {st.by.full?.n || 0} · ⚠️ נכשלו: {st.by.error?.n || 0}</p>
              {st.errors.map((e: any, i: number) => <p key={i} className="muted small"><Ico n="warn" />{e.title}: {e.store_error}</p>)}
              <StoreRetry />
            </>}
          </div>
          </> },
        ]} />
      </div>
    </>
  );
}
