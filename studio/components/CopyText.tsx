"use client";
import { useState } from "react";
import Ico, { IcoText } from "./Ico";

/** A button that copies a piece of text, and says so. */
export default function CopyText({ text, label }: { text: string; label: string }) {
  const [ok, setOk] = useState(false);
  return <button className="btn ghost" onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 2000); } catch {} }}>{ok ? <><Ico n="check" />{"הועתק"}</> : <IcoText t={label} />}</button>;
}
