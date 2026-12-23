"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";

type B = { id: string; bytes: number; rows: Record<string, number>; created_at: string; checked_at: string | null; check_ok: boolean | null; check_note: string | null };
const when = (d: any) => new Date(d).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
const mb = (b: number) => `${(b / 1024 / 1024).toFixed(1)}MB`;

/** 🩺 The site's health: the daily job, the database copies, and a button to check one opens. */
export default function HealthPanel() {
  const [d, setD] = useState<{ backups: B[]; cronAt: number | null } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const load = () => fetch("/api/admin/backup").then((r) => r.json()).then(setD).catch(() => {});
  useEffect(() => { load(); }, []);
  async function act(action: string) {
    setBusy(action); setMsg("");
    const r = await fetch("/api/admin/backup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
    const x = await r.json().catch(() => ({}));
    setBusy(null);
    setMsg(!r.ok ? `❌ ${x.error || "נכשל"}` : action === "backup" ? `✅ נוצר גיבוי (${mb(x.bytes)})` : `${x.ok ? "✅" : "❌"} ${x.note}`);
    load();
  }
  if (!d) return null;
  const last = d.backups[0];
  const cronOld = d.cronAt && Date.now() - d.cronAt > 26 * 3600_000;
  return (
    <div className="panel">
      <h2><Ico n="health" />בריאות האתר</h2>
      <p className="small" style={{ margin: "0 0 6px" }}>{d.cronAt ? <><Ico n={cronOld ? "warn" : "check"} />{`המשימה היומית רצה לאחרונה ב-${when(d.cronAt)}.`}</> : "המשימה היומית עוד לא רצה מאז העדכון."}</p>
      <p className="small" style={{ margin: "0 0 6px" }}>{last ? <><Ico n="save" />{`גיבוי אחרון: ${when(last.created_at)}, ${mb(last.bytes)}, מוצפן. נשמרים ${d.backups.length} גיבויים, אחד לכל יום.`}</> : <><Ico n="save" />{"עוד אין גיבוי. הראשון ייווצר במשימה היומית, או עכשיו בכפתור."}</>}</p>
      {last?.checked_at && <p className="small" style={{ margin: "0 0 6px" }}><Ico n={last.check_ok ? "check" : "x"} />{`בדיקת שחזור (${when(last.checked_at)}): ${last.check_note || ""}`}</p>}
      <p className="muted small" style={{ margin: "0 0 8px" }}>בנוסף, ב-Neon אפשר להחזיר את המסד לכל רגע ב-6 השעות האחרונות. הגיבוי שלנו מכסה את מה שמעבר לזה.</p>
      <div className="backupbox">
        <button className="btn ghost" disabled={!!busy} onClick={() => act("backup")}>{busy === "backup" ? <span className="spin" role="img" aria-label="טוען" /> : <><Ico n="save" />{"גיבוי עכשיו"}</>}</button>
        <button className="btn ghost" disabled={!!busy || !last} onClick={() => act("check")}>{busy === "check" ? <span className="spin" role="img" aria-label="טוען" /> : <><Ico n="search" />{"בדיקת שחזור"}</>}</button>
        <a className="btn ghost" href="/admin/studio"><Ico n="mic" />הפקות מקור</a>
      </div>
      {msg && <p className="small" style={{ margin: "8px 0 0" }}>{msg}</p>}
      <p className="muted small" style={{ margin: "8px 0 0" }}><Ico n="bell" />התראות לטלפון שלך: כשהמשימה היומית לא רצה, כשהרבה רצועות נכשלות בשעה אחת, כשיצירה נתקעת, כשיש שגיאה בשרת, וכשגיבוי נכשל.</p>
    </div>
  );
}
