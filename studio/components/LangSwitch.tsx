"use client";
import { useEffect } from "react";

const save = (l: string, keep = false) => fetch("/api/lang", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang: l, keep }) });

/** עב / EN: remembered in this browser and in the account, applied on the next render. Used by the header and its menu. */
export async function switchLang(l: "he" | "en") {
  document.cookie = `ys_lang=${l}; path=/; max-age=31536000; samesite=lax`;
  await save(l).catch(() => {});
  location.reload();
}

/** Keeps the browser and the account agreeing on the language. The switch itself is in the header. */
export default function LangSwitch({ lang, sync }: { lang: string; sync?: "cookie" | "account" | null }) {
  useEffect(() => {
    if (sync === "cookie") document.cookie = `ys_lang=${lang}; path=/; max-age=31536000; samesite=lax`;
    if (sync === "account") save(lang, true).catch(() => {});
  }, [sync, lang]);
  return null;
}
