"use client";
import { useState } from "react";
import Ico from "./Ico";
import { ask, tell } from "./Dialog";

/** Admin: block / unblock a user from the users table. */
export default function BlockBtn({ id, name, blocked }: { id: string; name: string; blocked: boolean }) {
  const [on, setOn] = useState(blocked);
  async function go() {
    const ok = on
      ? await ask(`לבטל את החסימה של ${name}?\nהמשתמש יוכל להתחבר שוב.`, { ok: "ביטול החסימה" })
      : await ask(`לחסום את ${name}?\nהמשתמש ינותק, לא יוכל להתחבר, והכרטיסים ששיתף יוסתרו מהספרייה.`, { ok: "כן, לחסום", danger: true });
    if (!ok) return;
    const r = await fetch("/api/admin/block", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, on: !on }) });
    if (r.ok) setOn(!on); else tell((await r.json().catch(() => ({}))).error || "משהו השתבש");
  }
  return <button className={`blockbtn${on ? " on" : ""}`} onClick={go} title={on ? "חסום. לחצו לביטול" : "חסימת המשתמש"}><Ico n="block" />{on ? "חסום" : "חסימה"}</button>;
}
