"use client";
import { useMemo, useState } from "react";
import FlipCard from "./FlipCard";
import Ico from "./Ico";
import MessageBox from "./MessageBox";
import BlockBtn from "./BlockBtn";
import type { Flag } from "@/lib/rights";
import { ask } from "./Dialog";

export type AdminCard = {
  id: string; title: string; created: number; owner: { id: string; name: string; email: string; blocked: boolean };
  tracks: { title: string; icon: string | null; duration: number }[];
  origins: ("upload" | "youtube" | "links" | "imported" | "library")[]; hosts: string[]; links: string[]; listen: string | null; suspect: boolean; flags: Flag[];
  library: "none" | "shown" | "hidden"; libId: string | null; onYoto: boolean;
};

const ORIGIN: Record<AdminCard["origins"][number], { label: string; icon: string }> = {
  upload: { label: "קבצים שהועלו", icon: "up" },
  youtube: { label: "יוטיוב", icon: "play" },
  links: { label: "קישורים", icon: "link" },
  imported: { label: "יובא מ-Yoto", icon: "refresh" },
  library: { label: "מהספרייה", icon: "books" },
};
const when = (t: number) => new Date(t).toLocaleDateString("he-IL", { day: "numeric", month: "numeric", year: "2-digit" });
const warnFor = (name: string, title: string) =>
  `שלום ${name},\nהכרטיס "${title}" שיצרת באתר מכיל תוכן שאין רשות להשתמש בו, ולכן הסרנו אותו.\nנבקש ליצור באתר רק כרטיסים מתוכן שמותר לך להשתמש בו.\nאם זה יקרה שוב, נצטרך לחסום את החשבון. תודה על ההבנה!`;

/** Admin: every card users made, with search and filters like the library, and the tools to act on one. */
export default function AllCards({ cards, suspectFirst, lastScan, words }: { cards: AdminCard[]; suspectFirst?: boolean; lastScan?: number; words?: string }) {
  const [list, setList] = useState(cards);
  const [text, setText] = useState("");
  const [orig, setOrig] = useState<AdminCard["origins"][number] | null>(null);
  const [lib, setLib] = useState<"all" | "none" | "shared">("all");
  const [onlySuspect, setOnlySuspect] = useState(!!suspectFirst);
  const [wordsText, setWordsText] = useState(words || "");
  const [scanMsg, setScanMsg] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const shown = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    return list.filter((c) => {
      if (orig && !c.origins.includes(orig)) return false;
      if (lib === "none" && c.library !== "none") return false;
      if (lib === "shared" && c.library === "none") return false;
      if (onlySuspect && !c.suspect) return false;
      if (!words.length) return true;
      const hay = [c.title, c.owner.name, c.owner.email, ...c.hosts, ...c.tracks.map((t) => t.title)].join(" ").toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [list, text, orig, lib, onlySuspect]);
  const count = (o: AdminCard["origins"][number]) => list.filter((c) => c.origins.includes(o)).length;

  async function remove(c: AdminCard, siteOnly = false) {
    const what = siteOnly ? "מהאתר בלבד (ב-Yoto של המשתמש הוא יישאר)" : c.onYoto ? "מהאתר ומחשבון ה-Yoto של המשתמש" : "מהאתר";
    if (!await ask(`להסיר את "${c.title}" של ${c.owner.name} ${what}? אי אפשר לבטל את זה.${c.library !== "none" ? " הכרטיס יוסתר גם מהספרייה." : ""}`, { ok: "הסרה", danger: true })) return;
    setBusy(c.id); setErr("");
    const r = await fetch(`/api/admin/cards/${c.id}${siteOnly ? "?siteOnly=1" : ""}`, { method: "DELETE" });
    const d = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) return setErr(`${c.title}: ${d.error || "ההסרה נכשלה"}`);
    setList((l) => l.filter((x) => x.id !== c.id));
  }
  /** Run the copyright look now, saving the extra words first. */
  async function scan() {
    setScanMsg("סורקים…");
    const r = await fetch("/api/admin/rights", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ words: wordsText }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setScanMsg(d.error || "הסריקה נכשלה");
    setScanMsg(`נסרקו ${d.cards} כרטיסים, ${d.flagged} חשודים. מרעננים…`);
    setTimeout(() => location.reload(), 900);
  }
  async function clearFlags(c: AdminCard) {
    const r = await fetch("/api/admin/rights", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cardId: c.id, ok: true }) });
    if (!r.ok) return setErr("לא הצלחנו לסמן את הכרטיס כתקין");
    setList((l) => l.map((x) => (x.id === c.id ? { ...x, suspect: false, flags: [] } : x)));
  }
  async function libHide(c: AdminCard, hide: boolean) {
    if (!c.libId) return;
    const r = hide ? await fetch(`/api/library/${c.libId}`, { method: "DELETE" })
      : await fetch(`/api/library/${c.libId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ hidden: false }) });
    if (!r.ok) return setErr((await r.json().catch(() => ({}))).error || "לא הצלחנו לשנות את הכרטיס בספרייה");
    setList((l) => l.map((x) => (x.id === c.id ? { ...x, library: hide ? "hidden" : "shown" } : x)));
  }

  return (
    <div>
      <div className="panel libsearch" style={{ marginTop: 10 }}>
        <input type="search" style={{ width: "100%", fontSize: 16, padding: "10px 14px", marginBottom: 8 }} placeholder="🔍 חיפוש: שם כרטיס, שם רצועה, אתר, שם או מייל של משתמש" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="ages topics" role="group" aria-label="מקור">
          <span className="small muted"><Ico n="tag" />מקור:</span>
          <button className={`chipbtn small${!orig ? " on" : ""}`} onClick={() => setOrig(null)}>הכל ({list.length})</button>
          {(Object.keys(ORIGIN) as AdminCard["origins"][number][]).map((o) => (
            <button key={o} className={`chipbtn small${orig === o ? " on" : ""}`} onClick={() => setOrig(orig === o ? null : o)}><Ico n={ORIGIN[o].icon} />{ORIGIN[o].label} ({count(o)})</button>
          ))}
        </div>
        <div className="ages topics" role="group" aria-label="ספרייה">
          <span className="small muted"><Ico n="books" />ספרייה:</span>
          {([["all", "הכל"], ["none", "לא שותפו"], ["shared", "שותפו"]] as const).map(([k, l]) => (
            <button key={k} className={`chipbtn small${lib === k ? " on" : ""}`} onClick={() => setLib(k)}>{l}</button>
          ))}
          <button className={`chipbtn small${onlySuspect ? " on" : ""}`} onClick={() => setOnlySuspect(!onlySuspect)} title="כרטיסים שהסריקה מצאה בהם סימנים להפרת זכויות יוצרים"><Ico n="warn" />חשודים ({list.filter((c) => c.suspect).length})</button>
        </div>
      </div>
      <details className="panel" style={{ marginTop: 10 }}>
        <summary><b><Ico n="warn" />סריקת זכויות יוצרים</b> <span className="small muted">{lastScan ? `· נסרק לאחרונה ${new Date(lastScan).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}` : "· עוד לא נסרק"}</span></summary>
        <p className="small muted">פעם ביום האתר עובר על כל הכרטיסים של כל המשתמשים ומחפש סימנים לתוכן שאינו שלהם: תוכן שבעלי זכויות ביקשו להוריד, קישורים לשירותים בתשלום (Audible, Storytel, Spotify ועוד), שמות מסחריים (דיסני, פרוזן, פפה פיג ועוד), הקלטות מסחריות מיוטיוב או מקבצים, ודיסקים מועתקים. כרטיסים חשודים חדשים מגיעים אליך בסיכום, ושום דבר לא נמחק לבד.</p>
        <label className="small"><b>מילים נוספות לחיפוש</b> (מילה או שם בכל שורה, למשל שם של אמן או סדרה):</label>
        <textarea rows={3} value={wordsText} onChange={(e) => setWordsText(e.target.value)} style={{ width: "100%", margin: "4px 0 8px" }} dir="auto" />
        <button className="btn primary small" onClick={scan}><Ico n="search" />לשמור ולסרוק עכשיו</button> <span className="small">{scanMsg}</span>
      </details>
      {err && <div className="err" role="alert">{err}</div>}
      <p className="small muted" style={{ textAlign: "center" }}>{shown.length} כרטיסים</p>
      <div className="gallery libgrid">
        {shown.map((c) => (
          <div key={c.id}>
            <FlipCard noEdit coverSrc={`/api/img/cover/${c.id}`} card={{ id: c.id, title: c.title, tracks: c.tracks }}
              badge={c.suspect ? "⚠️ חשוד" : undefined}
              footer={
                <div className="libfoot">
                  <p className="small" style={{ margin: "2px 0 4px", display: "flex", gap: 6, alignItems: "center", justifyContent: "center", flexWrap: "wrap" }}><a href={`/admin/users/${c.owner.id}`}><Ico n="user" />{c.owner.name}</a><BlockBtn id={c.owner.id} name={c.owner.name} blocked={c.owner.blocked} /></p>
                  <p className="small muted" style={{ margin: "0 0 6px" }} dir="ltr">{c.owner.email} · {when(c.created)}</p>
                  <div className="row" style={{ justifyContent: "center", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
                    {c.origins.map((o) => <span key={o} className={`pill ${o === "youtube" || o === "upload" ? "wait" : "ok"}`}><Ico n={ORIGIN[o].icon} />{ORIGIN[o].label}</span>)}
                    {c.library === "shown" && <span className="pill pick"><Ico n="books" />בספרייה</span>}
                    {c.library === "hidden" && <span className="pill wait"><Ico n="lock" />מוסתר בספרייה</span>}
                    {c.library === "none" && <span className="pill">פרטי</span>}
                  </div>
                  {c.flags.length > 0 && <div className="rflags">
                    {c.flags.map((f) => <p key={f.rule} className={`small rflag ${f.level}`}><Ico n="warn" />{f.detail}</p>)}
                    <button className="linkbtn small" onClick={() => clearFlags(c)}><Ico n="check" />בדקתי, הכרטיס תקין</button>
                  </div>}
                  {c.hosts.length > 0 && <p className="small muted" style={{ margin: "0 0 6px" }} dir="ltr">{c.hosts.slice(0, 4).join(" · ")}{c.hosts.length > 4 ? ` +${c.hosts.length - 4}` : ""}</p>}
                  {c.listen && <audio controls preload="none" src={c.listen} style={{ width: "100%", height: 34, marginBottom: 6 }} />}
                  <details className="cardtools">
                    <summary><Ico n="gear" />ניהול</summary>
                    {c.links.length > 0 && <details style={{ marginTop: 6 }}><summary className="small">קישורי המקור ({c.links.length})</summary>
                      <ul className="small" dir="ltr" style={{ margin: "4px 0", paddingInlineStart: 16, wordBreak: "break-all" }}>{c.links.map((l) => <li key={l}><a href={l} target="_blank" rel="noreferrer noopener">{l}</a></li>)}</ul></details>}
                    {c.library === "shown" && <button className="btn ghost small" style={{ width: "100%", marginTop: 6, padding: "6px" }} onClick={() => libHide(c, true)}><Ico n="lock" />הסתרה מהספרייה</button>}
                    {c.library === "hidden" && <button className="btn ghost small" style={{ width: "100%", marginTop: 6, padding: "6px" }} onClick={() => libHide(c, false)}><Ico n="books" />להציג שוב בספרייה</button>}
                    <button className="btn ghost small" style={{ width: "100%", marginTop: 6, padding: "6px" }} onClick={() => setMsg(msg === c.id ? null : c.id)}><Ico n="mail" />הודעה או אזהרה למשתמש</button>
                    {msg === c.id && <MessageBox userId={c.owner.id} name={c.owner.name} warning={warnFor(c.owner.name, c.title)} />}
                    <button className="btn ghost small" style={{ width: "100%", marginTop: 6, padding: "6px" }} disabled={busy === c.id} onClick={() => remove(c)}>{busy === c.id ? <span className="spin" role="img" aria-label="טוען" /> : <><Ico n="trash" />{c.onYoto ? "הסרת הכרטיס (מהאתר ומ-Yoto)" : "הסרת הכרטיס"}</>}</button>
                    {c.onYoto && <button className="linkbtn small" style={{ display: "block", margin: "6px auto 0" }} disabled={busy === c.id} onClick={() => remove(c, true)}>להסיר רק מהאתר</button>}
                  </details>
                </div>
              } />
          </div>
        ))}
      </div>
    </div>
  );
}
