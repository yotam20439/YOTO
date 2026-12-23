"use client";
import { useEffect, useState, type ReactNode } from "react";
import Glide from "./Glide";
import Ico from "./Ico";

type Tab = { id: string; label: string; icon: string; badge?: number; pane: ReactNode };
// old links (#notes from the admin summary push) open the tab that holds them
const ALIAS: Record<string, string> = { notes: "issues", pending: "review", suspect: "review", reports: "review" };

/** The admin page in tabs, so each subject is one screen instead of one long scroll. The open tab is kept in the address (#users). */
export default function AdminTabs({ tabs }: { tabs: Tab[] }) {
  const [cur, setCur] = useState(tabs[0].id);
  useEffect(() => {
    const read = () => {
      let h = location.hash.slice(1);
      if (!h) try { h = sessionStorage.getItem("admin_tab") || ""; } catch {}
      const id = ALIAS[h] || h;
      if (tabs.some((t) => t.id === id)) setCur(id);
      // a link to a section inside a tab (#suspect): open its tab, then bring the section into view
      if (ALIAS[h] && h !== id) setTimeout(() => document.getElementById(h)?.scrollIntoView({ block: "start" }), 50);
    };
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, [tabs]);
  const go = (id: string) => {
    setCur(id);
    try { sessionStorage.setItem("admin_tab", id); } catch {}
    history.replaceState(null, "", `${location.pathname}${location.search}#${id}`);
    scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };
  return (
    <>
      <nav className="atabs" role="tablist">
        <Glide />
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={cur === t.id} className={cur === t.id ? "on" : ""} onClick={() => go(t.id)}>
            <Ico n={t.icon} />{t.label}{t.badge ? <i className="abadge">{t.badge}</i> : null}
          </button>
        ))}
      </nav>
      {tabs.map((t) => <div key={t.id} role="tabpanel" hidden={cur !== t.id}>{t.pane}</div>)}
    </>
  );
}
