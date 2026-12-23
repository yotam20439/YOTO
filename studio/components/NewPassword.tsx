"use client";
import { useState } from "react";
import PasswordInput from "./PasswordInput";
import { pwChecks, PW_MIN } from "@/lib/pwrules";

/**
 * Choosing a new password (sign-up, reset, account): the password, the same again, and a checklist that updates as
 * you type, with the same rules the server checks (lib/pwrules). The form submits only when `pwChecks(...).ok`.
 */
export default function NewPassword({ pw, setPw, pw2, setPw2, label = "סיסמה", name = "password" }:
  { pw: string; setPw: (v: string) => void; pw2: string; setPw2: (v: string) => void; label?: string; name?: string }) {
  const [touched, setTouched] = useState(false);
  const c = pwChecks(pw, pw2);
  const show = touched || pw.length > 0;
  const Row = ({ ok, pending, text }: { ok: boolean; pending?: boolean; text: string }) => (
    <li className={ok ? "ok" : pending ? "wait" : "no"}><span aria-hidden="true">{ok ? "✓" : pending ? "•" : "✗"}</span>{text}</li>
  );
  return (
    <>
      <label htmlFor={`np-${name}`}>{label}</label>
      <PasswordInput id={`np-${name}`} required name={name} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} onBlur={() => setTouched(true)} dir="ltr" />
      <label htmlFor={`np-${name}-2`}>{label} שוב, לאימות</label>
      <PasswordInput id={`np-${name}-2`} required name={`${name}-again`} autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} dir="ltr"
        aria-invalid={pw2.length > 0 && !c.match} />
      {show && (
        <ul className="pwcheck" aria-live="polite">
          <Row ok={c.long} text={`לפחות ${PW_MIN} תווים`} />
          <Row ok={c.notCommon} pending={!c.long} text="לא סיסמה נפוצה (כמו 123456 או qwerty)" />
          <Row ok={c.match} pending={!pw2} text="שתי הסיסמאות זהות" />
        </ul>
      )}
    </>
  );
}
