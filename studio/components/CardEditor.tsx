"use client";
import { useEffect, useState } from "react";
import Loader from "./Loader";
import IconPicker from "./IconPicker";
import CoverPicker, { type CoverChoice } from "./CoverPicker";
import Ico from "./Ico";
import AddTracks from "./AddTracks";
import PodcastCoverOffer from "./PodcastCoverOffer";

type T = { id: string; title: string; icon: string | null; duration: number; included: boolean };
const fmt = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")} שעות` : `${Math.max(1, Math.round(s / 60))} דק׳`);

export default function CardEditor({ id }: { id: string }) {
  const [title, setTitle] = useState("");
  const [tracks, setTracks] = useState<T[] | null>(null);
  const [cover, setCover] = useState<CoverChoice>({});
  const [hasPhoto, setHasPhoto] = useState(false);
  const [exact, setExact] = useState(0);
  const [podcastCover, setPodcastCover] = useState(false);
  const [coverOffer, setCoverOffer] = useState(false);
  // a podcast card can switch to the new podcast-picture cover (offered; nothing changes without the press)
  useEffect(() => { fetch(`/api/podcast-covers?card=${encodeURIComponent(id)}`).then((r) => r.json()).then((d) => setCoverOffer((d.cards || []).some((c: any) => c.id === id))).catch(() => {}); }, [id]);
  const [picker, setPicker] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);
  const [del, setDel] = useState(false);
  const [alsoYoto, setAlsoYoto] = useState(true);
  const [ownOk, setOwnOk] = useState(false);
  const [share, setShare] = useState<{ shareable: boolean; privateCount: number; youtubeCount?: number; shared: string | null; pending?: string | null; rejected?: { why: string } | null } | null>(null);
  const [about, setAbout] = useState("");
  const [shareMsg, setShareMsg] = useState("");
  const [follow, setFollow] = useState<{ on: boolean; can: boolean; added: number; checked: number } | null>(null);
  const [followMsg, setFollowMsg] = useState("");
  const [adding, setAdding] = useState<{ job: string; n: number } | null>(null);
  const [fromYoto, setFromYoto] = useState(false);
  async function toggleFollow() {
    if (!follow) return;
    const on = !follow.on;
    setFollowMsg(on ? "בודקים אם יש פרקים חדשים…" : "");
    const r = await fetch(`/api/cards/${id}/follow`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setFollowMsg(d.error || "לא הצלחתי לשמור");
    setFollow({ ...follow, on });
    setFollowMsg(!on ? "הכרטיס כבר לא יתעדכן לבד." : d.added ? `🎉 נמצאו ${d.added} פרקים חדשים, והם עולים עכשיו לכרטיס.` : "✅ מעכשיו נבדוק כל בוקר אם יש פרק חדש, ונוסיף אותו לכרטיס.");
  }
  async function doShare(on: boolean) {
    setShareMsg("");
    const r = on ? await fetch("/api/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cardId: id, about, own: ownOk || !!share?.shared }) })
                 : await fetch(`/api/library/${share!.shared}`, { method: "DELETE" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setShareMsg(d.error || "נכשל");
    setShare({ ...share!, shared: on && !d.pending ? d.id : null, pending: on && d.pending ? d.id : null });
    setShareMsg(!on ? "הכרטיס הוסתר מהספרייה." : d.pending ? "⏳ תודה! הכרטיס נשלח לאישור, ויופיע בספרייה אחרי שנבדוק אותו. נעדכן אתכם." : "🎉 הכרטיס בספרייה! כל אחד יכול עכשיו להוסיף אותו ל-Yoto שלו.");
  }
  async function remove() {
    setBusy(true); setErr("");
    const r = await fetch(`/api/cards/${id}${alsoYoto ? "" : "?keepYoto=1"}`, { method: "DELETE" });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setDel(false); return setErr(d.error || "המחיקה נכשלה"); }
    location.href = "/home?deleted=1";
  }
  useEffect(() => {
    fetch(`/api/cards/${id}`).then(async (r) => {
      if (r.status === 401) return (location.href = `/?next=/cards/${id}`);
      const d = await r.json();
      if (!r.ok) return setErr(d.error || "הכרטיס לא נמצא");
      setTitle(d.title); setTracks(d.tracks); setCover({ theme: d.theme }); setPodcastCover(d.theme === "podcast"); setHasPhoto(d.hasPhoto); setExact(d.exactCover ? d.updated || 1 : 0); setShare(d.share); setFollow(d.follow || null); setFromYoto(!!d.fromYoto); if (d.fromYoto) setAlsoYoto(false);
      if (d.share && location.hash === "#share") setTimeout(() => document.getElementById("share")?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
    });
  }, [id]);
  if (err && !tracks) return <div className="wrap"><div className="err" role="alert">{err}</div><a href="/home">חזרה</a></div>;
  if (!tracks) return <Loader />;
  const on = tracks.filter((t) => t.included);
  const off = tracks.filter((t) => !t.included);
  const set = (tid: string, p: Partial<T>) => { setTracks((ts) => ts!.map((t) => (t.id === tid ? { ...t, ...p } : t))); setSaved(false); };
  function moveTo(tid: string, beforeId: string | null) {
    setTracks((ts) => {
      const list = [...ts!]; const from = list.findIndex((t) => t.id === tid); const [it] = list.splice(from, 1);
      const at = beforeId ? list.findIndex((t) => t.id === beforeId) : list.filter((t) => t.included).length;
      list.splice(at < 0 ? list.length : at, 0, it); return list;
    });
    setSaved(false);
  }
  async function save() {
    setBusy(true); setErr(""); setSaved(false);
    const body: any = { title, theme: cover.theme ?? null, tracks: on.map((t) => ({ id: t.id, title: t.title, icon: t.icon })) };
    if (cover.photo) body.photo = cover.photo; else if (cover.photo === null) body.photo = null;
    const r = await fetch(`/api/cards/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error || "השמירה נכשלה");
    setSaved(true);
    if (cover.photo) setHasPhoto(true); if (cover.photo === null) setHasPhoto(false);
    if (cover.photo !== undefined) setExact(0);
  }
  return (
    <div className="wrap">
      <a href="/home" className="small">→ חזרה לכרטיסים שלי</a>
      <h1 className="ttl"><Ico n="pencil" />{fromYoto ? title : "עריכת כרטיס"}</h1>
      {fromYoto ? <div className="okbox"><Ico n="lock" />הכרטיס הזה הגיע מה-Yoto שלכם, ולכן הוא נשאר בדיוק כמו שהוא: האתר לא משנה בו רצועות, אייקונים או כריכה. רוצים לשנות אותו? עושים את זה באפליקציה של Yoto.</div> : <>
      {coverOffer && <PodcastCoverOffer cardId={id} title="כריכה חדשה עם התמונה של הפודקאסט" onDone={() => { setPodcastCover(true); setCover({ theme: "podcast" }); setHasPhoto(false); setExact(0); }} />}
      <p className="muted">משנים אייקונים, שמות, סדר וכריכה. בשמירה הכרטיס מתעדכן ב-Yoto, וגם הכרטיס הפיזי יתעדכן בפעם הבאה שהנגן יתחבר לרשת. לא צריך לקשר אותו מחדש.</p>
      <div className="panel">
        <label htmlFor="ce-title" style={{ marginTop: 0 }}>שם הכרטיס</label>
        <input id="ce-title" type="text" value={title} onChange={(e) => { setTitle(e.target.value); setSaved(false); }} />
        <details className="coverbox" open>
          <summary><Ico n="palette" /><b>כריכה ורקע</b></summary>
          <CoverPicker artCard={podcastCover ? id : undefined} title={title} icons={on.map((t) => t.icon).filter(Boolean) as string[]} titles={on.map((t) => t.title)} value={cover} hasSavedPhoto={hasPhoto} exactSrc={exact ? `/api/img/cover/${id}?v=${exact}` : undefined}
            onChange={(c) => { setCover(c); setSaved(false); }} />
        </details>
      </div>
      <div className="panel">
        <div className="row between"><h2 className="h3" style={{ margin: 0 }}>רצועות</h2><span className="pill">{on.length} רצועות · {fmt(on.reduce((n, t) => n + (t.duration || 0), 0))}</span></div>
        <p className="muted small">גוררים את הידית ⠿ כדי לשנות את הסדר, ולוחצים על אייקון כדי להחליף אותו.</p>
        <ul className="tracks">
          {on.map((t, i) => (
            <li key={t.id} className={drag === t.id ? "dragging" : ""} onDragOver={(e) => { if (drag) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); if (drag && drag !== t.id) moveTo(drag, t.id); setDrag(null); }}>
              <span className="handle" role="button" tabIndex={0} aria-label={`הזזת הרצועה ${t.title}: חץ למעלה או למטה`} onKeyDown={(e) => {
                const d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0, el = e.currentTarget;
                if (!d) return;
                e.preventDefault();
                if (d < 0 && i > 0) moveTo(t.id, on[i - 1].id); if (d > 0 && i < on.length - 1) moveTo(on[i + 1].id, t.id);
                setTimeout(() => el.focus(), 0);
              }} draggable onDragStart={(e) => { setDrag(t.id); e.dataTransfer.setData("text/plain", t.id); }} onDragEnd={() => setDrag(null)}>⠿</span>
              <span className="num">{i + 1}</span>
              <button className="icobtn" title="לבחור אייקון אחר" aria-label={`לבחור אייקון אחר לרצועה ${t.title}`} onClick={() => setPicker(t.id)}><img src={`/api/img/icon/${encodeURIComponent(t.icon || "star")}`} alt={`אייקון: ${t.title}`} /></button>
              <input type="text" aria-label={`שם רצועה ${i + 1}`} value={t.title} onChange={(e) => set(t.id, { title: e.target.value })} />
              <span className="dur">{fmt(t.duration || 0)}</span>
              {i > 0 && <button className="btn ghost mobile-only" style={{ padding: "4px 9px" }} title="למעלה" onClick={() => moveTo(t.id, on[i - 1].id)}>↑</button>}
              <button className="btn ghost" style={{ padding: "4px 10px" }} title="להוריד מהכרטיס" onClick={() => set(t.id, { included: false })}><Ico n="x" /></button>
            </li>
          ))}
        </ul>
        {off.length > 0 && (
          <details style={{ marginTop: 10 }}>
            <summary className="small"><b>{off.length} רצועות שהוצאו</b> (לחצו כדי להחזיר)</summary>
            <ul className="tracks">{off.map((t) => (
              <li key={t.id}><span className="t">{t.title}</span><button className="btn ghost" style={{ padding: "4px 10px" }} onClick={() => { set(t.id, { included: true }); moveTo(t.id, null); }}>+ החזרה</button></li>
            ))}</ul>
          </details>
        )}
        {adding ? <div className="okbox" style={{ marginTop: 12 }}><Ico n="hourglass" />{`מוסיפים ${adding.n} ${adding.n === 1 ? "רצועה" : "רצועות"} לכרטיס. זה לוקח כמה דקות, ואפשר לסגור את הדף.`} <a href={`/jobs/${adding.job}`}><b>לראות את ההתקדמות ←</b></a></div>
          : <AddTracks cardId={id} onAdded={(job, n) => setAdding({ job, n })} />}
      </div>
      {err && <div className="err" role="alert">{err}</div>}
      {saved && <div className="okbox" role="status"><Ico n="check" />נשמר! הכרטיס עודכן ב-Yoto.</div>}
      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn primary big" onClick={save} disabled={busy || !on.length}>{busy ? <><span className="spin" role="img" aria-label="טוען" /> מעדכנים ב-Yoto…</> : "שמירה ועדכון ב-Yoto ✓"}</button>
        <a className="btn ghost" href="/home">חזרה</a>
      </div>
      </>}
      {fromYoto && (
        <div className="panel">
          <div className="row between"><h2 className="h3" style={{ margin: 0 }}>רצועות</h2><span className="pill">{on.length} רצועות · {fmt(on.reduce((n, t) => n + (t.duration || 0), 0))}</span></div>
          <ul className="tracks">{on.map((t, i) => (
            <li key={t.id}><span className="num">{i + 1}</span><img src={`/api/img/icon/${encodeURIComponent(t.icon || "star")}`} alt={`אייקון: ${t.title}`} width={24} height={24} /><span className="t">{t.title}</span><span className="dur">{fmt(t.duration || 0)}</span></li>
          ))}</ul>
          {err && <div className="err" role="alert">{err}</div>}
        </div>
      )}
      {follow?.can && (
        <div className="sharebox follow">
          <div style={{ flex: "1 1 260px" }}>
            <b><Ico n="bell" />פרקים חדשים לבד</b>
            <p className="muted small" style={{ margin: "2px 0 0" }}>
              {follow.on ? <>הכרטיס עוקב אחרי הפודקאסט. כל בוקר נבדוק אם יצא פרק חדש ונוסיף אותו לסוף הכרטיס, ישר לנגן.{follow.added ? ` עד עכשיו נוספו ${follow.added} פרקים.` : ""}</>
                : "הפודקאסט מוציא פרקים חדשים? אפשר לתת לכרטיס להתעדכן לבד: כל פרק חדש יתווסף אליו בבוקר, בלי ליצור כרטיס חדש."}
            </p>
            {followMsg && <p className="small" style={{ margin: "6px 0 0" }}><b>{followMsg}</b></p>}
          </div>
          <button className={`btn ${follow.on ? "ghost" : "primary"}`} onClick={toggleFollow}>{follow.on ? "להפסיק לעקוב" : <><Ico n="bell" />{"לעקוב אחרי הפודקאסט"}</>}</button>
        </div>
      )}
      {share && (
        <div className="sharebox" id="share">
          <div style={{ flex: "1 1 260px" }}>
            <b><Ico n="globe" />שיתוף בספרייה</b>
            <p className="muted small" style={{ margin: "2px 0 6px" }}>
              {share.rejected && !share.pending && !share.shared ? <>הכרטיס לא אושר לספרייה{share.rejected.why ? <>, כי {share.rejected.why.replace(/[.\s]+$/, "")}</> : null}. אצלכם הוא ממשיך לעבוד כרגיל{share.shareable ? ", ואפשר לתקן ולשתף שוב" : ""}.</>
                : share.pending && !share.shared ? <>⏳ הכרטיס מחכה לאישור, ויופיע ב<a href="/library">ספרייה</a> אחרי שנבדוק אותו. נעדכן אתכם כשזה קורה.</>
                : share.shared ? <>הכרטיס מופיע ב<a href="/library">ספריית הכרטיסים המוכנים</a>. אחרי שמירה של שינויים לוחצים "עדכון בספרייה".</>
                : share.shareable ? <>הכרטיס עבד לכם? שתפו אותו, וחברים רשומים באתר יוכלו להוסיף אותו ל-Yoto שלהם בלחיצה. תמונה אישית לא משותפת.<br /><b>שתפו רק תוכן שמותר להפיץ:</b> פודקאסטים ציבוריים, תוכן שיצרתם בעצמכם, או תוכן שקיבלתם עליו אישור. לא מוזיקה מסחרית.</>
                : share.youtubeCount ? "כרטיסים מיוטיוב לא נכנסים לספרייה: התנאים של יוטיוב אוסרים להוריד ולהפיץ את התוכן. הכרטיס נשאר אצלכם כרגיל."
                : "אפשר לשתף אחרי שהכרטיס נוצר."}
            </p>
            {share.shareable && !share.shared && share.privateCount > 0 && (
              <label className="sharecheck small" style={{ display: "flex", gap: 8, alignItems: "flex-start", margin: "4px 0 8px" }}>
                <input type="checkbox" checked={ownOk} onChange={(e) => setOwnOk(e.target.checked)} style={{ marginTop: 3 }} />
                <span>בכרטיס יש {share.privateCount === 1 ? "הקלטה או קובץ" : `${share.privateCount} הקלטות או קבצים`} שהעליתם בעצמכם. אני מאשר/ת שהם נוצרו על ידי (או שקיבלתי אישור לשתף), ושאין בהם פרטים אישיים כמו שם מלא, כתובת או טלפון, וגם לא הקלטות אישיות של ילדים. אחרי השיתוף הם יהיו גלויים לכל מי שבאתר.</span>
              </label>
            )}
            {share.shareable && !share.pending && <input type="text" value={about} onChange={(e) => setAbout(e.target.value)} aria-label="תיאור קצר לספרייה" placeholder="משפט קצר לספרייה, למשל: שירי ערש לגיל 2-5" maxLength={200} />}
            {shareMsg && <p className="small" style={{ margin: "6px 0 0" }}><b>{shareMsg}</b></p>}
          </div>
          {share.shareable && !share.pending && (
            <div className="row">
              <button className="btn primary" onClick={() => doShare(true)} disabled={!share.shared && share.privateCount > 0 && !ownOk}>{share.shared ? <><Ico n="refresh" />{"עדכון בספרייה"}</> : <><Ico n="globe" />{"שיתוף בספרייה"}</>}</button>
              {share.shared && <button className="btn ghost" onClick={() => doShare(false)}>הסרה</button>}
            </div>
          )}
        </div>
      )}
      <div className="danger">
        <div><b>מחיקת הכרטיס</b><p className="muted small" style={{ margin: "2px 0 0" }}>{fromYoto ? "מוחק את הכרטיס מהאתר בלבד. ב-Yoto שלכם הוא נשאר כמו שהוא." : "מוחק את הכרטיס מהאתר, ואם תבחרו גם מספריית ה-Yoto שלכם."}</p></div>
        <button className="btn ghost dangerbtn" onClick={() => setDel(true)}><Ico n="trash" />מחיקת הכרטיס</button>
      </div>
      {del && (
        <div className="modal" role="dialog" aria-modal="true" onClick={() => !busy && setDel(false)}>
          <div className="panel" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>למחוק את "{title}"?</h3>
            <p className="small">הכרטיס יימחק מהאתר. אי אפשר לבטל את זה.</p>
            {!fromYoto && <label style={{ display: "flex", flexWrap: "nowrap", fontWeight: 600, gap: 10, alignItems: "flex-start" }}>
              <input type="checkbox" checked={alsoYoto} onChange={(e) => setAlsoYoto(e.target.checked)} style={{ width: 20, height: 20, marginTop: 2, flex: "0 0 20px" }} />
              <span>למחוק גם מספריית ה-Yoto<br /><span className="muted small" style={{ fontWeight: 400 }}>אם הכרטיס מקושר לכרטיס פיזי, הכרטיס הפיזי יפסיק לנגן את התוכן הזה, ואפשר יהיה לקשר אותו לתוכן אחר.</span></span>
            </label>}
            <div className="row" style={{ marginTop: 16 }}>
              <button className="btn primary dangerfill" onClick={remove} disabled={busy}>{busy ? <span className="spin" role="img" aria-label="טוען" /> : "כן, למחוק"}</button>
              <button className="btn ghost" data-esc onClick={() => setDel(false)} disabled={busy}>ביטול</button>
            </div>
          </div>
        </div>
      )}
      {picker && (
        <IconPicker title={tracks.find((t) => t.id === picker)?.title || ""} current={tracks.find((t) => t.id === picker)?.icon || undefined}
          onClose={() => setPicker(null)} onPick={(ref) => { set(picker, { icon: ref }); setPicker(null); }} />
      )}
    </div>
  );
}
