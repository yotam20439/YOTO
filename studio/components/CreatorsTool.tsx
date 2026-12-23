"use client";
import { useState } from "react";
import Ico from "./Ico";

type Res = { link: string; title: string; lib: { id: string; title: string } | null; badge: { he: string; en: string } };

/** For creators: paste a link to your content, get a link (and a button) your listeners use to add it to Yoto. */
export default function CreatorsTool({ en }: { en: boolean }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [r, setR] = useState<Res | null>(null);
  const [copied, setCopied] = useState("");
  const T = (he: string, e: string) => (en ? e : he);
  const go = async (ev: React.FormEvent) => {
    ev.preventDefault(); setErr(""); setR(null); setBusy(true);
    const x = await fetch("/api/creators", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
    const d = await x.json().catch(() => ({}));
    setBusy(false);
    if (!x.ok) return setErr(d.error || T("משהו השתבש", "Something went wrong"));
    setR(d);
  };
  const copy = async (k: string, text: string) => { try { await navigator.clipboard.writeText(text); setCopied(k); setTimeout(() => setCopied(""), 1800); } catch { /* the text is on screen to copy by hand */ } };
  const name = r?.title || T("הפודקאסט שלנו", "our podcast");
  const postHe = r ? `🎧 יש לכם נגן Yoto? אפשר להוסיף את ${name} כרטיס בלחיצה, בחינם, ופרקים חדשים מתעדכנים לבד:\n${r.link}` : "";
  const postEn = r ? `🎧 Have a Yoto player? Add ${name} as a card in one tap, free, and new episodes update by themselves:\n${r.link}` : "";
  const badge = r ? (en ? r.badge.en : r.badge.he) : "";
  const html = r ? `<a href="${r.link}"><img src="${badge}" alt="${en ? "Add to Yoto" : "הוסיפו ל-Yoto"}" width="300"></a>` : "";
  const Copy = ({ k, text, label }: { k: string; text: string; label?: string }) => <button type="button" className="btn ghost small" onClick={() => copy(k, text)}><Ico n={copied === k ? "check" : "memo"} />{copied === k ? T("הועתק", "Copied") : label || T("העתקה", "Copy")}</button>;
  return (
    <div className="panel">
      <form onSubmit={go}>
        <label htmlFor="cr-url">{T("קישור לתוכן שלכם", "Link to your content")}</label>
        <div className="row" style={{ gap: 8 }}>
          <input id="cr-url" dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://open.spotify.com/show/… · RSS · Apple Podcasts" style={{ flex: 1 }} />
          <button className="btn primary" disabled={busy || !url.trim()}>{busy ? <span className="spin" role="img" aria-label="טוען" /> : <Ico n="link" />}{T("ליצור קישור", "Make the link")}</button>
        </div>
      </form>
      {err && <div className="err" role="alert">{err}</div>}
      {r && (
        <div style={{ marginTop: 16, display: "grid", gap: 14 }}>
          {r.lib && <p className="okbox small"><Ico n="check" />{T(`"${r.lib.title}" כבר מוכן בספרייה, אז המאזינים יוסיפו אותו ממש בלחיצה אחת.`, `"${r.lib.title}" is already ready in the library, so listeners add it in a single tap.`)}</p>}
          <div>
            <b>{T("הקישור", "The link")}</b>
            <div className="row" style={{ gap: 8, alignItems: "center" }}><input dir="ltr" readOnly aria-label={T("הקישור", "The link")} value={r.link} style={{ flex: 1 }} onFocus={(e) => e.target.select()} /><Copy k="link" text={r.link} /></div>
          </div>
          <div>
            <b>{T("פוסט מוכן", "A ready post")}</b>
            <textarea readOnly aria-label={T("פוסט מוכן", "A ready post")} value={en ? postEn : postHe} rows={3} dir={en ? "ltr" : "rtl"} />
            <div className="row" style={{ gap: 8 }}><Copy k="post" text={en ? postEn : postHe} />{!en && <Copy k="posten" text={postEn} label="העתקה באנגלית" />}</div>
          </div>
          <div>
            <b>{T("כפתור לאתר או לניוזלטר", "A button for your site or newsletter")}</b>
            <p style={{ margin: "6px 0" }}><a href={r.link} target="_blank" rel="noreferrer"><img src={badge} alt={en ? "Add to Yoto" : "הוסיפו ל-Yoto"} width={260} /></a></p>
            <div className="row" style={{ gap: 8, alignItems: "center" }}><input dir="ltr" readOnly aria-label={T("קוד לכפתור", "Code for the button")} value={html} style={{ flex: 1, fontSize: 13 }} onFocus={(e) => e.target.select()} /><Copy k="html" text={html} /></div>
          </div>
        </div>
      )}
    </div>
  );
}
