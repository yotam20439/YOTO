"use client";
import { InstallBanner, NotifyButton, NotifyPrompt, OldAppNotice } from "./AppBits";
import Loader from "./Loader";
import { Px } from "./Doodles";
import { useEffect, useRef, useState } from "react";
import FlipCard, { type CardData } from "./FlipCard";
import Ico from "./Ico";
import FeedStack from "./FeedStack";
import YotoImport from "./YotoImport";
import YotoAccountName, { type YAccount } from "./YotoAccountName";
import MailAsk from "./MailAsk";
import OwnShareAsk from "./OwnShareAsk";
import PersonalSoon from "./PersonalSoon";
import SupportAsk from "./SupportAsk";
import { ask } from "./Dialog";
import PollCard from "./PollCard";
import RequestsCard from "./RequestsCard";

type Me = { yotoAccount?: YAccount | null; name: string; yoto: boolean; yotoWaiting?: number; askEmail?: boolean; helperOnline: boolean; familyOwner?: string | null };
type Job = { helper?: boolean; id: string; title: string; status: string; total: number; done: number };
const STATUS: Record<string, string> = { resolving: "אוסף את התוכן…", review: "מחכה לאישור שלך", processing: "מעלה ל-Yoto…", needs_yoto: "צריך לחבר מחדש את Yoto", done: "מוכן", empty: "לא נמצא תוכן" };

export default function HomeView({ moveCard }: { moveCard?: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [cards, setCards] = useState<CardData[]>([]);
  const [recs, setRecs] = useState(0);
  const [imp, setImp] = useState(false);
  const [ownDone, setOwnDone] = useState(false);
  const [soonDone, setSoonDone] = useState(false);
  const qs = typeof window !== "undefined" ? new URLSearchParams(location.search) : null;
  const flash = qs?.get("yoto");
  const deleted = qs?.get("deleted") === "1";
  // right after the first Yoto connection: the cards already made in Yoto are offered at once
  useEffect(() => { if (new URLSearchParams(location.search).get("yimport") === "1") setImp(true); }, []);
  const closeImp = (changed: boolean) => {
    setImp(false);
    if (location.search.includes("yimport")) history.replaceState(null, "", location.pathname + location.hash);
    if (changed) { fetch("/api/cards").then((r) => r.json()).then((d) => setCards(d.cards || [])); fetch("/api/me").then((r) => r.json()).then((d) => d && setMe(d)); }
  };
  useEffect(() => {
    const load = () => {
      fetch("/api/me").then((r) => (r.status === 401 ? (location.href = "/") : r.json())).then((d) => d && setMe(d));
      fetch("/api/jobs").then((r) => r.json()).then((d) => setJobs(d.jobs || []));
      fetch("/api/cards").then((r) => r.json()).then((d) => setCards(d.cards || []));
    };
    load();
    fetch("/api/invites").then((r) => r.json()).then((d) => setRecs((d.recordings || []).length)).catch(() => {});
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, []);
  // "my cards" in the menu: the list loads late, so scroll once it's there
  const jumped = useRef(false);
  useEffect(() => {
    if (jumped.current || !me || location.hash !== "#mycards") return;
    const el = document.getElementById("mycards");
    if (el) { jumped.current = true; for (const t of [80, 900, 1800]) setTimeout(() => el.scrollIntoView({ behavior: t < 500 ? "smooth" : "auto", block: "start" }), t); }
  });
  if (!me) return <Loader />;
  const importBox = <YotoImport member={!!me?.familyOwner} open={imp} onClose={closeImp} />;
  const active = jobs.filter((j) => !["done", "empty"].includes(j.status));
  const firstDone = cards.length > 0;
  return (
    <div className="wrap">
      {importBox}
      {moveCard}
      <MailAsk show={!!me.askEmail && !imp} />
      <OwnShareAsk show={!me.askEmail && !imp && !!me.yoto} onSettled={() => setOwnDone(true)} />
      <PersonalSoon show={!me.askEmail && !imp && !!me.yoto && ownDone} onSettled={() => setSoonDone(true)} />
      <SupportAsk show={!me.askEmail && !imp && !!me.yoto && ownDone && soonDone} />
      {flash === "ok" && <div className="okbox"><Ico n="check" />חשבון ה-Yoto חובר בהצלחה!{me.yotoAccount && <div className="small" style={{ marginTop: 4 }}><div><YotoAccountName a={me.yotoAccount} /></div><span>לא החשבון שבאפליקציית Yoto שלכם?</span> <a href="/api/yoto/connect?back=/home&switch=1">להתחבר עם חשבון Yoto אחר</a></div>}</div>}
      {deleted && <div className="okbox"><Ico n="trash" />הכרטיס נמחק.</div>}
      {recs > 0 && <div className="okbox">{recs === 1 ? <><Ico n="mic" />{"הקלטה חדשה מחכה לכם."}</> : <><Ico n="mic" />{`${recs} הקלטות חדשות מחכות לכם.`}</>} <a href="/new"><b>ליצור כרטיס ←</b></a></div>}
      {flash === "denied" && <div className="err" role="alert">החיבור ל-Yoto בוטל. אפשר לנסות שוב מתי שתרצו.</div>}
      {flash === "retry" && <div className="err" role="alert">החיבור ל-Yoto לא הושלם. לחצו שוב על "חיבור ל-Yoto" (בלי לרענן את המסך של Yoto באמצע).</div>}

      {(!me.yoto || !firstDone) && (
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>3 צעדים ואתם שם</h2>
          <div className="check done"><div className="n"><Ico n="check" /></div><div className="body"><h3>יצירת משתמש</h3><p className="muted small">בוצע. הכול נשמר כאן.</p></div></div>
          <div className={`check ${me.yoto ? "done" : "now"}`}>
            <div className="n">{me.yoto ? <Ico n="check" /> : 2}</div>
            <div className="body">
              <h3>חיבור חשבון ה-Yoto</h3>
              {me.yoto ? <p className="muted small">מחובר. הכרטיסים יופיעו אצלכם בספרייה באפליקציית Yoto.</p> : (
                <>
                  <p className="muted small">תועברו לאתר של Yoto, תתחברו עם החשבון של הנגן, ותלחצו <b>Accept</b>. בסוף תחזרו לכאן אוטומטית.</p>
                  <a className="btn primary" href="/api/yoto/connect" style={{ marginTop: 8 }}>חיבור ל-Yoto</a>
                </>
              )}
            </div>
          </div>
          <div className={`check ${firstDone ? "done" : me.yoto ? "now" : ""}`}>
            <div className="n">{firstDone ? <Ico n="check" /> : 3}</div>
            <div className="body"><h3>הכרטיס הראשון</h3><p className="muted small">מדביקים קישור לפודקאסט, לסיפורים או לפלייליסט, ואנחנו עושים את השאר.</p>
              {me.yoto && <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap", justifyContent: "center" }}><a className="btn primary" href="/new">+ כרטיס חדש</a><a className="btn ghost" href="/library"><Ico n="books" />או כרטיס מוכן, בלחיצה</a></div>}
              {me.yoto && (me.yotoWaiting
                ? <div className="note small" style={{ marginTop: 12 }}><b>{me.yotoWaiting === 1 ? "מצאנו כרטיס אחד שכבר יצרתם באפליקציית Yoto." : `מצאנו ${me.yotoWaiting} כרטיסים שכבר יצרתם באפליקציית Yoto.`}</b> אפשר לייבא אותם לכאן ולערוך: שמות, אייקונים, סדר ורצועות.<br /><button type="button" className="btn ghost small" style={{ marginTop: 8 }} onClick={() => setImp(true)}><Ico n="refresh" />לייבא מ-Yoto</button></div>
                : <p className="small" style={{ margin: "10px 0 0" }}>כבר יצרתם כרטיסים באפליקציית Yoto? <button type="button" className="linkbtn" onClick={() => setImp(true)}>לייבא אותם לכאן ולערוך</button></p>)}</div>
          </div>
        </div>
      )}

      <OldAppNotice />
      <PollCard />
      <RequestsCard />
      {me.yoto && firstDone && !!me.yotoWaiting && (
        <div className="panel yoffer"><Ico n="refresh" size={34} /><p><b>{me.yotoWaiting === 1 ? "יש לכם כרטיס אחד באפליקציית Yoto שעוד לא כאן." : `יש לכם ${me.yotoWaiting} כרטיסים באפליקציית Yoto שעוד לא כאן.`}</b> מייבאים אותם ועורכים מכאן: שמות, אייקונים, סדר ורצועות.</p><button className="btn primary" onClick={() => setImp(true)}>לייבא</button></div>
      )}
      {me.yoto && <FeedStack />}
      {me.yoto && firstDone && <InstallBanner />}
      {me.yoto && firstDone && <NotifyPrompt />}
      {me.yoto && firstDone && (
        <div className="row between" id="mycards"><h1 className="ttl"><Px name="chest" size={40} />הכרטיסים שלי</h1><div className="row"><a className="btn ghost" href="/account#family" title="חשבון משפחתי"><Ico n="grandma" />משפחה</a><button className="btn ghost" onClick={() => setImp(true)} title="ייבוא ועדכון של כרטיסים שיצרתם באפליקציית Yoto"><Ico n="refresh" />סנכרון מ-Yoto</button><a className="btn ghost" href="/library"><Ico n="books" />מהספרייה</a><a className="btn ghost" href="/mix" title="כרטיס חדש מרצועות של כמה כרטיסים"><Ico n="swap" />מיקס</a><a className="btn primary big" href="/new">+ כרטיס חדש</a></div></div>
      )}

      {me.yoto && firstDone && <a className="note small" href="/personal" style={{ display: "flex", gap: 8, alignItems: "center", textDecoration: "none" }}><Ico n="sparkle" /><span><b>בקרוב: כרטיס אישי.</b> סיפור מקורי שהילד/ה שלכם הגיבור/ה שלו, עם השם שלו/ה, מוקרא ומוכן בנגן. למשתמשים נבחרים שתורמים לקהילה ←</span></a>}
      {active.length > 0 && (
        <>
          <h2>בתהליך</h2>
          {active.map((j) => (
            <a key={j.id} href={`/jobs/${j.id}`} className="panel" style={{ display: "block", textDecoration: "none" }}>
              <div className="row between">
                <b>{j.title || "כרטיס חדש"}</b>
                <span className="jobstate">
                {j.helper && !me?.helperOnline
                  ? <span className="pill wait"><Ico n="play" />מחכה לעוזר ליוטיוב במחשב</span>
                  : <span className={`pill ${j.status === "review" || j.status === "needs_yoto" ? "wait" : "run"}`}>{j.status !== "review" && j.status !== "needs_yoto" && <span className="spin" role="img" aria-label="טוען" />}{STATUS[j.status] || j.status}</span>}
                <button className="jobx" title="ביטול ההכנה" aria-label="ביטול ההכנה" onClick={async (e) => {
                  e.preventDefault(); e.stopPropagation();
                  if (!await ask(`לבטל את ההכנה של "${j.title || "כרטיס חדש"}"?`)) return;
                  await fetch(`/api/jobs/${j.id}`, { method: "DELETE" });
                  setJobs((l: any) => (l || []).filter((x: any) => x.id !== j.id));
                }}><Ico n="x" /></button>
                </span>
              </div>
              {j.status === "processing" && j.total > 0 && <div className="bar" style={{ marginTop: 10 }}><i style={{ width: `${Math.round((100 * j.done) / j.total)}%` }} /></div>}
            </a>
          ))}
        </>
      )}

      {cards.length > 0 && (
        <>
          {!(me.yoto && firstDone) && <h2>הכרטיסים שלי</h2>}
          <p className="muted small">לחצו על כרטיס כדי להפוך אותו ולראות מה יש בו.</p>
          <div className="gallery">{cards.map((c: any) => <FlipCard key={c.id} card={c} noEdit={c.mine === false} footer={c.mine === false ? <p className="small muted" style={{ margin: "6px 0 0", textAlign: "center" }}><Ico n="grandma" />{`נוצר ע״י ${c.by}`}</p> : undefined} />)}</div>
        </>
      )}
      {me.familyOwner && <p className="note small" style={{ marginTop: 30 }}><Ico n="grandma" />{me.yoto ? `החשבון המשפחתי של ${me.familyOwner}: הכרטיסים שלך עולים ל-Yoto של המשפחה.` : `החיבור של ${me.familyOwner} ל-Yoto פג. בקשו ממנו/ה להיכנס לאתר ולחבר מחדש, ואז אפשר להמשיך.`}</p>}
      {me.yoto && !me.familyOwner && (
        <p className="muted small" style={{ marginTop: 40 }}>
          <button className="btn ghost small" style={{ padding: "4px 10px" }} onClick={async () => { await fetch("/api/yoto/disconnect", { method: "POST" }); location.reload(); }}>ניתוק Yoto</button>
        </p>
      )}
    </div>
  );
}
