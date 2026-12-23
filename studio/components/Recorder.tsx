"use client";
import { radioQuiet } from "@/lib/radio";
import { useEffect, useRef, useState } from "react";
import Ico from "./Ico";

/** Mono 16-bit WAV, which every converter accepts (the browser records webm or mp4, depending on the phone). */
async function toWav(blob: Blob): Promise<Blob> {
  const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
  const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
  const rate = 22050;
  const off = new OfflineAudioContext(1, Math.ceil(audio.duration * rate), rate);
  const src = off.createBufferSource(); src.buffer = audio; src.connect(off.destination); src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  ctx.close().catch(() => {});
  const buf = new ArrayBuffer(44 + pcm.length * 2), v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true);
  return new Blob([buf], { type: "audio/wav" });
}
const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const MAX = 30 * 60;

/** 🎙️ Record a story straight from the phone or computer; the recording joins the card like an uploaded file. */
export default function Recorder({ onFile, useLabel = "✅ להוסיף לכרטיס", namePlaceholder = "שם לרצועה, למשל: סבתא מספרת על הים" }: { onFile: (f: File) => void | Promise<void>; useLabel?: string; namePlaceholder?: string }) {
  const [state, setState] = useState<"idle" | "rec" | "done" | "busy">("idle");
  const [secs, setSecs] = useState(0);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [level, setLevel] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const blob = useRef<Blob | null>(null);
  const timer = useRef<any>(null);
  const stream = useRef<MediaStream | null>(null);
  const raf = useRef<number>(0);
  useEffect(() => () => { clearInterval(timer.current); cancelAnimationFrame(raf.current); stream.current?.getTracks().forEach((t) => t.stop()); }, []);

  async function start() {
    setErr("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return setErr("הדפדפן הזה לא מאפשר הקלטה. נסו בכרום או בספארי עדכניים.");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      stream.current = s;
      radioQuiet(); // not into the recording
      const type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported?.(t));
      const r = new MediaRecorder(s, type ? { mimeType: type } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        s.getTracks().forEach((t) => t.stop()); cancelAnimationFrame(raf.current); setLevel(0);
        blob.current = new Blob(chunks.current, { type: r.mimeType || "audio/webm" });
        setUrl(URL.createObjectURL(blob.current)); setState("done");
      };
      r.start(1000); rec.current = r;
      setSecs(0); setState("rec");
      const t0 = Date.now();
      timer.current = setInterval(() => { const x = (Date.now() - t0) / 1000; setSecs(x); if (x >= MAX) stop(); }, 250);
      // a small level meter, so you can see the microphone hears you
      const ac = new AudioContext(), an = ac.createAnalyser(); ac.createMediaStreamSource(s).connect(an); an.fftSize = 256;
      const d = new Uint8Array(an.frequencyBinCount);
      const loop = () => { an.getByteTimeDomainData(d); let m = 0; for (const x of d) m = Math.max(m, Math.abs(x - 128)); setLevel(m / 128); raf.current = requestAnimationFrame(loop); };
      loop();
    } catch { setErr("לא קיבלתי גישה למיקרופון. אשרו את הגישה בדפדפן ונסו שוב."); }
  }
  function stop() { clearInterval(timer.current); rec.current?.state === "recording" && rec.current.stop(); }
  function reset() { if (url) URL.revokeObjectURL(url); setUrl(""); blob.current = null; setState("idle"); setSecs(0); }
  async function use() {
    if (!blob.current) return;
    setState("busy"); setErr("");
    let file: File;
    try {
      const wav = await toWav(blob.current);
      const title = (name.trim() || `הקלטה ${new Date().toLocaleDateString("he-IL")}`).replace(/[\\/:*?"<>|]+/g, " ");
      file = new File([wav], `${title}.wav`, { type: "audio/wav" });
    } catch { setErr("לא הצלחתי לעבד את ההקלטה. נסו להקליט שוב."); setState("done"); return; }
    // if sending fails, the recording stays here so it can be sent again
    try { await onFile(file); setName(""); reset(); } catch { setState("done"); }
  }
  return (
    <div className="recorder">
      {state === "idle" && <button type="button" className="btn ghost rec-btn" onClick={start}><span className="dot" /> הקלטה מהמיקרופון</button>}
      {state === "rec" && (
        <div className="rec-live">
          <span className="dot live" style={{ transform: `scale(${1 + level * 1.6})` }} />
          <b className="rec-time">{mm(secs)}</b>
          <span className="muted small">מקליטים… עד 30 דקות</span>
          <button type="button" className="btn primary" onClick={stop}><Ico n="stop" />סיום</button>
        </div>
      )}
      {(state === "done" || state === "busy") && (
        <div className="rec-done">
          <audio controls aria-label="ההקלטה" src={url} />
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={namePlaceholder} aria-label={namePlaceholder} maxLength={80} />
          <div className="row">
            <button type="button" className="btn primary" onClick={use} disabled={state === "busy"}>{state === "busy" ? <span className="spin" role="img" aria-label="טוען" /> : useLabel}</button>
            <button type="button" className="btn ghost" onClick={reset} disabled={state === "busy"}><Ico n="trash" />להקליט מחדש</button>
          </div>
        </div>
      )}
      {err && <div className="err small" role="alert">{err}</div>}
    </div>
  );
}
