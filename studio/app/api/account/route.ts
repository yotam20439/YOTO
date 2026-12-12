import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { verifyLogin, setPassword, endSession, startSession } from "@/lib/auth";
import { deleteAccount } from "@/lib/account";
import { q } from "@/lib/db";
import { isAge } from "@/lib/ages";

/** Change the name, or the password (with the current one). */
export async function PATCH(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  if (typeof b.name === "string") {
    const name = b.name.trim().slice(0, 60);
    if (!name) return fail("צריך שם");
    await q("update users set name=$2 where id=$1", [u.id, name]);
  }
  if (typeof b.weekly === "boolean") await q("update users set weekly=$2 where id=$1", [u.id, b.weekly]);
  if (typeof b.emailOk === "boolean") await (await import("@/lib/mail")).setEmailOk(u.id, b.emailOk, "account");
  if (b.kidAge !== undefined) await q("update users set kid_age=$2 where id=$1", [u.id, isAge(b.kidAge) ? b.kidAge : null]);
  if (b.newPassword !== undefined) {
    try { await verifyLogin(u.email, String(b.password || "")); } catch { return fail("הסיסמה הנוכחית לא נכונה", 401); }
    try { await setPassword(u.id, String(b.newPassword)); } catch (e: any) { return fail(e.message); }
    await startSession(u.id); // this device stays signed in; every other one is signed out
  }
  return json({ ok: true });
}

/** Delete the account, after the password is typed again. */
export async function DELETE(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  try { await verifyLogin(u.email, String(b.password || "")); } catch { return fail("הסיסמה לא נכונה", 401); }
  await deleteAccount(u.id);
  await endSession();
  return json({ ok: true });
}
