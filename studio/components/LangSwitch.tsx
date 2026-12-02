"use client";
import { useEffect } from "react";

/** עב / EN: remembered in this browser and in the account, applied on the next render. */
export default function LangSwitch({ lang, sync }: { lang: string; sync?: "cookie" | "account" | null }) {
  const save = (l: string, keep = false) => fetch("/api/lang", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang: l, keep }) });
  useEffect(() => {
    // the account's choice reached this browser, or this browser's earlier choice goes into the account
    if (sync === "cookie") document.cookie = `ys_lang=${lang}; path=/; max-age=31536000; samesite=lax`;
    if (sync === "account") save(lang, true).catch(() => {});
  }, [sync, lang]);
  const set = async (l: string) => {
    document.cookie = `ys_lang=${l}; path=/; max-age=31536000; samesite=lax`;
    await save(l).catch(() => {});
    location.reload();
  };
  return (
    <button className="langsw" translate="no" onClick={() => set(lang === "en" ? "he" : "en")} aria-label={lang === "en" ? "עברית" : "English"} title={lang === "en" ? "עברית" : "English"}>
      {lang === "en" ? "עב" : "EN"}
    </button>
  );
}
