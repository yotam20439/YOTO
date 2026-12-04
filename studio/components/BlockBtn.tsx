"use client";
import { useState } from "react";
import Ico from "./Ico";

/** Admin: block / unblock a user from the users table. */
export default function BlockBtn({ id, name, blocked }: { id: string; name: string; blocked: boolean }) {
  const [on, setOn] = useState(blocked);
  async function go() {
    if (!confirm(on ? `לבטל את החסימה של ${name}?` : `לחסום את ${name}? המשתמש ינותק, לא יוכל להתחבר, והכרטיסים ששיתף יוסתרו מהספרייה.`)) return;
    const r = await fetch("/api/admin/block", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, on: !on }) });
    if (r.ok) setOn(!on); else alert((await r.json().catch(() => ({}))).error || "משהו השתבש");
  }
  return <button className={`agechip${on ? " on" : ""}`} onClick={go} title={on ? "חסום. לחצו לביטול" : "חסימת המשתמש"}>{on ? <><Ico n="block" />{"חסום"}</> : "חסימה"}</button>;
}
