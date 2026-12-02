"use client";
import { useEffect } from "react";
import EN from "@/lib/i18n-en.json";

/**
 * English mode: the site is written in Hebrew, and this swaps every Hebrew text on screen for its English
 * version as the page renders (texts, placeholders, titles, the tab title). Texts with numbers or names
 * in them match by pattern ("{0} tracks"). Anything inside translate="no" (card names, track names) stays.
 */
const HEB = /[֐-׿]/;
const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const exact = new Map<string, string>();
const patterns: { re: RegExp; en: string }[] = [];
for (const [he, en] of Object.entries(EN as Record<string, string>)) {
  const k = norm(he);
  if (/\{\d\}/.test(k)) {
    const re = new RegExp("^" + k.split(/\{\d\}/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.+?)") + "$");
    patterns.push({ re, en });
  } else exact.set(k, en);
}
patterns.sort((a, b) => b.re.source.length - a.re.source.length);

export function tr(s: string): string {
  if (!s || !HEB.test(s)) return s;
  const lead = s.match(/^\s*/)![0], trail = s.match(/\s*$/)![0];
  const core = norm(s);
  let out = exact.get(core);
  if (out === undefined) {
    for (const p of patterns) {
      const m = core.match(p.re);
      if (m) { out = p.en.replace(/\{(\d)\}/g, (_, i) => tr(m[+i + 1] || "")); break; }
    }
  }
  return out === undefined ? s : lead + out + trail;
}

const ATTRS = ["placeholder", "title", "aria-label", "alt"];
const skip = (n: Node | null) => !!(n && (n as Element).closest?.("[translate=no], script, style, textarea, [contenteditable]"));

function walk(root: Node) {
  if (root.nodeType === 3) {
    const p = root.parentElement;
    if (p && !skip(p)) { const v = root.nodeValue || ""; if (HEB.test(v)) { const t = tr(v); if (t !== v) root.nodeValue = t; } }
    return;
  }
  if (root.nodeType !== 1 || skip(root)) return;
  const el = root as Element;
  for (const a of ATTRS) { const v = el.getAttribute(a); if (v && HEB.test(v)) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } }
  if (el.tagName === "INPUT" && ["button", "submit"].includes((el as HTMLInputElement).type)) { const v = (el as HTMLInputElement).value; if (HEB.test(v)) (el as HTMLInputElement).value = tr(v); }
  for (const c of Array.from(el.childNodes)) walk(c);
}

export default function Translate() {
  useEffect(() => {
    walk(document.body);
    if (HEB.test(document.title)) document.title = tr(document.title);
    document.documentElement.classList.add("tr-ready");
    const mo = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === "characterData") walk(m.target);
        else if (m.type === "attributes") walk(m.target);
        else m.addedNodes.forEach(walk);
      }
      if (HEB.test(document.title)) document.title = tr(document.title);
    });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    // the tab title can be set later, in <head> (streamed metadata, page changes)
    const fixTitle = () => { if (!HEB.test(document.title)) return; const t = tr(document.title); if (t !== document.title) document.title = t; };
    const ho = new MutationObserver(fixTitle);
    ho.observe(document.head, { subtree: true, childList: true, characterData: true });
    fixTitle();
    // window.confirm/alert texts come from code, not the page
    const c = window.confirm.bind(window);
    window.confirm = (msg?: string) => c(tr(String(msg ?? "")));
    return () => { mo.disconnect(); ho.disconnect(); };
  }, []);
  return null;
}
