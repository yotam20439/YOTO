"use client";
/** עב / EN: remembered in a cookie, applied on the next render. */
export default function LangSwitch({ lang }: { lang: string }) {
  const set = (l: string) => { document.cookie = `ys_lang=${l}; path=/; max-age=31536000; samesite=lax`; location.reload(); };
  return (
    <button className="langsw" translate="no" onClick={() => set(lang === "en" ? "he" : "en")} aria-label={lang === "en" ? "עברית" : "English"} title={lang === "en" ? "עברית" : "English"}>
      {lang === "en" ? "עב" : "EN"}
    </button>
  );
}
