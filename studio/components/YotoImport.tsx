"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";
import YotoAccountName, { type YAccount } from "./YotoAccountName";

type YCard = { cardId: string; title: string; cover: string | null; tracks: number; ok: boolean; reason?: string; imported: boolean; big?: boolean };
type Big = { mode: "split" | "range"; from: number; to: number };
const MAX = 100;
type Done = { id: string; title: string };
type SCard = { cardId: string; title: string; cover: string | null; tracks: number; ok: boolean; reason?: string; imported: boolean };

const RIGHTS = "האתר מקפיד לשמור על זכויות יוצרים של התוכן המקורי, אנא הקפידו לא להעלות תכנים המפרים זכויות יוצרים. תוכן שיפר את המדיניות ירד מהאתר.";

/** "Sync from Yoto": cards made in the Yoto app come into "my cards" (editable here), and can then be shared to the library. */
export default function YotoImport({ open, onClose, member }: { open: boolean; member?: boolean; onClose: (changed: boolean) => void }) {
  const [step, setStep] = useState<"load" | "list" | "run" | "done" | "error">("load");
  const [cards, setCards] = useState<YCard[]>([]);
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [bigOpt, setBigOpt] = useState<Record<string, Big>>({});
  const [account, setAccount] = useState<YAccount | null>(null);
  const [refreshed, setRefreshed] = useState(0);
  const [err, setErr] = useState("");
  const [progress, setProgress] = useState([0, 0]);
  const [done, setDone] = useState<Done[]>([]);
  const [failed, setFailed] = useState<{ title: string; reason: string }[]>([]);
  const [share, setShare] = useState<Set<string>>(new Set());
  const [shareState, setShareState] = useState<"" | "run" | "ok">("");
  const [shareErr, setShareErr] = useState<string[]>([]);
  // cards other people shared with me in Yoto: only if the user chooses to include them
  const [withShared, setWithShared] = useState(false);
  const [sState, setSState] = useState<"" | "load" | "list" | "error">("");
  const [sCards, setSCards] = useState<SCard[]>([]);
  const [sPick, setSPick] = useState<Set<string>>(new Set());
  const [sErr, setSErr] = useState("");
  const [sDone, setSDone] = useState<Done[]>([]);

  useEffect(() => {
    if (!open) return;
    setStep("load"); setErr(""); setDone([]); setFailed([]); setShare(new Set()); setShareState(""); setShareErr([]); setRefreshed(0);
    setWithShared(false); setSState(""); setSCards([]); setSPick(new Set()); setSErr(""); setSDone([]);
    (async () => {
      // first bring cards that came in earlier up to date, then list what's new
      const rf = await fetch("/api/yoto/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh: true }) }).then((r) => r.json()).catch(() => ({}));
      if (rf?.updated) setRefreshed(rf.updated);
      const r = await fetch("/api/yoto/import");
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(d.error || "משהו השתבש"); setStep("error"); return; }
      const list: YCard[] = d.cards || [];
      setCards(list);
      setAccount(d.account || null);
      setPick(new Set(list.filter((c) => c.ok || c.big).map((c) => c.cardId)));
      setBigOpt(Object.fromEntries(list.filter((c) => c.big).map((c) => [c.cardId, { mode: "split", from: 1, to: MAX } as Big])));
      setStep("list");
    })();
  }, [open]);

  const loadShared = async (on: boolean) => {
    setWithShared(on);
    if (!on || sState === "list") return;
    setSState("load"); setSErr("");
    const r = await fetch("/api/yoto/import?shared=1");
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setSErr(d.error || "לא הצלחנו לקרוא את הכרטיסים ששותפו איתכם"); setSState("error"); return; }
    setSCards(d.cards || []); setSState("list");
  };

  if (!open) return null;
  const fresh = cards.filter((c) => !c.imported);
  const ready = fresh.filter((c) => c.ok || c.big);
  const already = cards.filter((c) => c.imported).length;

  const sIds = withShared ? [...sPick] : [];
  const total = pick.size + sIds.length;

  const run = async () => {
    const bigIds = new Set(cards.filter((c) => c.big).map((c) => c.cardId));
    const ids = [...pick];
    // regular cards six at a time; a big card on its own (it becomes new cards in Yoto, which takes longer)
    const batches: { ids: string[]; big?: Record<string, Big> }[] = [];
    const small = ids.filter((x) => !bigIds.has(x));
    for (let i = 0; i < small.length; i += 6) batches.push({ ids: small.slice(i, i + 6) });
    for (const x of ids.filter((x) => bigIds.has(x))) batches.push({ ids: [x], big: { [x]: bigOpt[x] } });
    const all = ids.length + sIds.length;
    setStep("run"); setProgress([0, all]);
    const got: Done[] = [], bad: { title: string; reason: string }[] = [], sGot: Done[] = [];
    let n = 0;
    for (const bt of batches) {
      const r = await fetch("/api/yoto/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(bt) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(d.error || "הייבוא נכשל"); setStep("error"); return; }
      got.push(...(d.done || [])); bad.push(...(d.failed || []));
      n += bt.ids.length; setProgress([n, all]);
    }
    // shared cards are copied into the user's own account, a few at a time
    for (let i = 0; i < sIds.length; i += 4) {
      const part = sIds.slice(i, i + 4);
      const r = await fetch("/api/yoto/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shared: part }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(d.error || "ההעתקה נכשלה"); setStep("error"); return; }
      sGot.push(...(d.done || [])); bad.push(...(d.failed || []));
      n += part.length; setProgress([n, all]);
    }
    setDone(got); setSDone(sGot); setFailed(bad); setStep("done");
  };

  const doShare = async () => {
    setShareState("run");
    const errs: string[] = [];
    for (const id of share) {
      const r = await fetch("/api/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cardId: id }) });
      if (!r.ok) { const d = await r.json().catch(() => ({})); errs.push(`${done.find((x) => x.id === id)?.title}: ${d.error || "השיתוף נכשל"}`); }
    }
    setShareErr(errs); setShareState("ok");
  };

  const toggle = (set: Set<string>, id: string, f: (s: Set<string>) => void) => { const s = new Set(set); s.has(id) ? s.delete(id) : s.add(id); f(s); };

  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={(x) => { if (x.target === x.currentTarget && step !== "run") onClose(step === "done" || refreshed > 0); }}>
      <div className="modalbox yimport">
        {step !== "run" && <button className="x" aria-label="סגירה" onClick={() => onClose(step === "done" || refreshed > 0)}>✕</button>}
        <h3><Ico n="refresh" />סנכרון מה-Yoto שלי</h3>
        <p className="note small" style={{ marginTop: 0 }}><Ico n="warn" />{RIGHTS}</p>

        {step === "load" && <p className="muted"><span className="spin" role="img" aria-label="טוען" /> בודקים אילו כרטיסים יש לכם ב-Yoto…</p>}
        {step === "error" && <div className="err" role="alert">{err}</div>}

        {step === "list" && (
          <>
            {account && <p className="small" style={{ margin: "0 0 8px" }}><span>מהחשבון</span> <YotoAccountName a={account} /></p>}
            {refreshed > 0 && <p className="okbox small"><Ico n="check" />{refreshed === 1 ? "כרטיס אחד עודכן לפי השינויים שעשיתם באפליקציית Yoto." : `${refreshed} כרטיסים עודכנו לפי השינויים שעשיתם באפליקציית Yoto.`}</p>}
            {!fresh.length ? (
              <p>{already ? "כל הכרטיסים שיצרתם ב-Yoto כבר נמצאים כאן. 🎉" : "לא מצאנו בחשבון ה-Yoto כרטיסים שיצרתם בעצמכם (Make Your Own)."}</p>
            ) : (
              <>
                <p className="small">אלה הכרטיסים שיצרתם באפליקציית Yoto. מה שתבחרו יופיע ב"הכרטיסים שלי", ותוכלו לשנות שם, אייקונים וסדר, למחוק רצועות ולהוסיף חדשות. השינויים נשמרים ישר באותו כרטיס בנגן. <b>שום קובץ לא מועלה מחדש.</b></p>
                {ready.length > 1 && <p className="small" style={{ margin: "0 0 6px" }}><button type="button" className="linkbtn" onClick={() => setPick(pick.size === ready.length ? new Set() : new Set(ready.map((c) => c.cardId)))}>{pick.size === ready.length ? "לבטל את הבחירה" : "לבחור הכל"}</button></p>}
                <div className="ylist">
                  {fresh.map((c) => {
                    const o = bigOpt[c.cardId];
                    const parts = Math.ceil(c.tracks / MAX);
                    return (
                      <div key={c.cardId} className="ywrap">
                        <label className={`yrow ${c.ok || c.big ? "" : "off"}`}>
                          <input type="checkbox" disabled={!c.ok && !c.big} checked={pick.has(c.cardId)} onChange={() => toggle(pick, c.cardId, setPick)} />
                          <span className="ycover">{c.cover ? <img src={c.cover} alt={`כריכה: ${c.title}`} /> : <Ico n="headphones" />}</span>
                          <span className="ytext"><b>{c.title}</b><span className="muted small">{c.ok ? `${c.tracks} רצועות` : c.reason}</span></span>
                        </label>
                        {c.big && pick.has(c.cardId) && o && (
                          <div className="ybig small">
                            <label><input type="radio" checked={o.mode === "split"} onChange={() => setBigOpt({ ...bigOpt, [c.cardId]: { ...o, mode: "split" } })} />{`לפצל ל-${parts} כרטיסים של עד ${MAX} רצועות`}</label>
                            <label><input type="radio" checked={o.mode === "range"} onChange={() => setBigOpt({ ...bigOpt, [c.cardId]: { ...o, mode: "range" } })} />לייבא רק חלק: רצועות</label>
                            {o.mode === "range" && (
                              <span className="yrange">
                                {"מ-"}<input type="number" min={1} max={c.tracks} value={o.from} onChange={(e) => { const f = Math.max(1, Math.min(c.tracks, Number(e.target.value) || 1)); setBigOpt({ ...bigOpt, [c.cardId]: { ...o, from: f, to: Math.min(Math.max(o.to, f), f + MAX - 1) } }); }} />
                                {"עד "}<input type="number" min={o.from} max={Math.min(c.tracks, o.from + MAX - 1)} value={o.to} onChange={(e) => { const t = Math.max(o.from, Math.min(c.tracks, o.from + MAX - 1, Number(e.target.value) || o.from)); setBigOpt({ ...bigOpt, [c.cardId]: { ...o, to: t } }); }} />
                                <span className="muted">{`(${o.to - o.from + 1} רצועות, עד ${MAX})`}</span>
                              </span>
                            )}
                            <span className="muted">{o.mode === "split" ? `ב-Yoto ייווצרו ${parts} כרטיסים חדשים עם אותו שמע.` : "ב-Yoto ייווצר כרטיס חדש עם הרצועות שבחרתם."} הכרטיס המקורי נשאר ב-Yoto כמו שהוא.</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {already > 0 && <p className="muted small">{already === 1 ? "כרטיס אחד כבר נמצא כאן ולא מופיע ברשימה." : `${already} כרטיסים כבר נמצאים כאן ולא מופיעים ברשימה.`}</p>}

              </>
            )}
            <div className="sharebox" style={{ marginTop: 14 }}>
              <label className="row" style={{ gap: 8, alignItems: "center", cursor: "pointer" }}>
                <input type="checkbox" role="switch" className="switch" checked={withShared} onChange={(e) => loadShared(e.target.checked)} />
                <b>לכלול גם כרטיסים שאחרים שיתפו איתי ב-Yoto</b>
              </label>
              <p className="muted small" style={{ margin: "6px 0 0" }}>כרטיסים שמופיעים אצלכם באפליקציה תחת Shared cards. כל כרטיס שתבחרו יועתק לחשבון שלכם ככרטיס חדש שלכם, שאפשר לערוך כאן. הכרטיס המקורי לא משתנה. כרטיסים של Yoto עצמה (שנקנו או חינמיים) לא מופיעים כאן.</p>
              {withShared && sState === "load" && <p className="muted small"><span className="spin" role="img" aria-label="טוען" /> בודקים אילו כרטיסים שותפו איתכם…</p>}
              {withShared && sState === "error" && <div className="err" role="alert">{sErr}</div>}
              {withShared && sState === "list" && (() => {
                const sFresh = sCards.filter((c) => !c.imported);
                const sDoneN = sCards.length - sFresh.length;
                return (
                  <>
                    {!sFresh.length ? <p className="small" style={{ marginBottom: 0 }}>{sDoneN ? "כל הכרטיסים ששותפו איתכם כבר הועתקו לכאן." : "לא מצאנו כרטיסים ששותפו איתכם ב-Yoto."}</p> : (
                      <div className="ylist" style={{ marginTop: 8 }}>
                        {sFresh.map((c) => (
                          <label key={c.cardId} className={`yrow ${c.ok ? "" : "off"}`}>
                            <input type="checkbox" disabled={!c.ok} checked={sPick.has(c.cardId)} onChange={() => toggle(sPick, c.cardId, setSPick)} />
                            <span className="ycover">{c.cover ? <img src={c.cover} alt={`כריכה: ${c.title}`} /> : <Ico n="headphones" />}</span>
                            <span className="ytext"><b>{c.title}</b><span className="muted small">{c.ok ? `${c.tracks} רצועות` : c.reason}</span></span>
                          </label>
                        ))}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
            {!member && <p className="note small" style={{ marginTop: 14 }}><b>לא רואים כאן את הכרטיסים שלכם?</b> <span>כנראה שהאתר מחובר לחשבון Yoto אחר מזה שבאפליקציה.</span> <a href="/api/yoto/connect?back=/home&switch=1">להתחבר עם חשבון Yoto אחר</a></p>}
            <button className="btn primary big" style={{ width: "100%", marginTop: 12 }} disabled={!total} onClick={run}>
              <Ico n="download" />{total === 1 ? "לייבא כרטיס אחד" : total ? `לייבא ${total} כרטיסים` : "בוחרים כרטיסים לייבוא"}
            </button>
          </>
        )}

        {step === "run" && (
          <>
            <p><span className="spin" role="img" aria-label="טוען" /> מייבאים… {progress[0]}/{progress[1]}</p>
            <div className="bar"><i style={{ width: `${progress[1] ? Math.round((100 * progress[0]) / progress[1]) : 0}%` }} /></div>
          </>
        )}

        {step === "done" && (
          <>
            {done.length > 0 && <p className="okbox"><Ico n="check" />{done.length === 1 ? "כרטיס אחד נוסף ל\"הכרטיסים שלי\"." : `${done.length} כרטיסים נוספו ל"הכרטיסים שלי".`} לוחצים על כרטיס ועל "עריכה" כדי לשנות אותו.</p>}
            {sDone.length > 0 && <p className="okbox"><Ico n="check" />{sDone.length === 1 ? `"${sDone[0].title}" מועתק לחשבון שלכם` : `${sDone.length} כרטיסים ששותפו איתכם מועתקים לחשבון שלכם`}. ההעתקה נמשכת כמה דקות ברקע, והכרטיסים יופיעו ב"הכרטיסים שלי".</p>}
            {failed.length > 0 && <div className="note small"><b>לא נכנסו:</b><ul style={{ margin: "4px 0 0" }}>{failed.map((f, i) => <li key={i}>{f.title}: {f.reason}</li>)}</ul></div>}
            {done.length > 0 && shareState !== "ok" && (
              <div className="sharebox" style={{ marginTop: 14 }}>
                <h4 style={{ margin: "0 0 6px" }}><Ico n="globe" />לשתף גם בספרייה?</h4>
                <p className="small" style={{ margin: "0 0 8px" }}>חברים רשומים באתר יוכלו להוסיף את הכרטיסים לנגן שלהם בלחיצה. <b>שתפו רק תוכן שמותר להפיץ:</b> פודקאסטים וסיפורים ציבוריים, תוכן שיצרתם בעצמכם, או תוכן שקיבלתם עליו אישור. לא מוזיקה מסחרית, לא הקלטות פרטיות ולא תוכן שנקנה.</p>
                <div className="ylist">
                  {done.map((c) => (
                    <label key={c.id} className="yrow">
                      <input type="checkbox" checked={share.has(c.id)} onChange={() => toggle(share, c.id, setShare)} />
                      <span className="ycover"><img src={`/api/img/cover/${c.id}`} alt={`כריכה: ${c.title}`} /></span>
                      <span className="ytext"><b>{c.title}</b></span>
                    </label>
                  ))}
                </div>
                <div className="row" style={{ marginTop: 10, gap: 8 }}>
                  <button className="btn primary" disabled={!share.size || shareState === "run"} onClick={doShare}>{shareState === "run" ? <span className="spin" role="img" aria-label="טוען" /> : <Ico n="globe" />}{share.size > 1 ? `לשתף ${share.size} כרטיסים` : "לשתף בספרייה"}</button>
                  <button className="btn ghost" onClick={() => onClose(true)}>לא עכשיו</button>
                </div>
              </div>
            )}
            {shareState === "ok" && (
              <>
                {share.size - shareErr.length > 0 && <p className="okbox"><Ico n="globe" />{share.size - shareErr.length === 1 ? "הכרטיס נשלח לספרייה. תודה! הוא יופיע שם אחרי שנאשר אותו." : `${share.size - shareErr.length} כרטיסים נשלחו לספרייה. תודה! הם יופיעו שם אחרי שנאשר אותם.`}</p>}
                {shareErr.length > 0 && <div className="err" role="alert">{shareErr.map((e, i) => <div key={i}>{e}</div>)}</div>}
              </>
            )}
            {(shareState === "ok" || !done.length) && <button className="btn primary" style={{ marginTop: 12 }} onClick={() => onClose(true)}>סיום</button>}
          </>
        )}
      </div>
    </div>
  );
}
