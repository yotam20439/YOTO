"use client";
import { useState, type InputHTMLAttributes } from "react";
import Ico from "./Ico";

/** A password field with an eye button to show what was typed. */
export default function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <span className="pwfield">
      <input {...props} type={show ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button type="button" className="pweye" onClick={() => setShow(!show)} aria-label={show ? "להסתיר את הסיסמה" : "להציג את הסיסמה"} title={show ? "להסתיר את הסיסמה" : "להציג את הסיסמה"}>
        <Ico n={show ? "hidden" : "eyes"} size={22} />
      </button>
    </span>
  );
}
