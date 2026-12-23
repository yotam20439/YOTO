"use client";
import { useLayoutEffect, useRef } from "react";

/**
 * The selected tab's background, as one piece that glides to whichever sibling has class "on".
 * Put it as the first child of a tab row (.tabs, .sorts, .atabs); the row's own CSS gives the pill its look.
 */
export default function Glide() {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current, row = el?.parentElement;
    if (!el || !row) return;
    row.classList.add("glides");
    let raf = 0;
    const place = () => {
      const on = row.querySelector(":scope > .on") as HTMLElement | null;
      if (!on) { el.style.opacity = "0"; return; }
      el.style.opacity = "1";
      el.style.width = `${on.offsetWidth}px`;
      el.style.height = `${on.offsetHeight}px`;
      el.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
    };
    place();
    // the first placement jumps; only changes after it glide
    raf = requestAnimationFrame(() => { raf = requestAnimationFrame(() => el.classList.add("ready")); });
    const mo = new MutationObserver(place);
    mo.observe(row, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
    const ro = new ResizeObserver(place);
    ro.observe(row);
    for (const c of Array.from(row.children)) ro.observe(c);
    document.fonts?.ready.then(place).catch(() => {});
    return () => { cancelAnimationFrame(raf); mo.disconnect(); ro.disconnect(); row.classList.remove("glides"); };
  }, []);
  return <span ref={ref} className="glide" aria-hidden="true" />;
}
