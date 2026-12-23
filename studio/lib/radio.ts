"use client";
import { useSyncExternalStore } from "react";

/**
 * The radio: one audio element for the whole site, kept outside the pages, so it goes on playing while they change.
 * It is a live stream: "off" closes the connection (no data used), and "on" joins whatever is on the air at that moment.
 */
const BASE = "https://radio.myostudio.net";
export const STREAM = `${BASE}/kids.mp3`;
const KEEP = "ys_radio"; // this tab was listening: after a full page load the radio comes back on
export type RadioState = { on: boolean; wait: boolean; blocked: boolean; air: boolean | null; now: string; listeners: number };
const OFF: RadioState = { on: false, wait: false, blocked: false, air: null, now: "", listeners: 0 };
let st = OFF, audio: HTMLAudioElement | null = null, retry: ReturnType<typeof setTimeout> | undefined;
const subs = new Set<() => void>();
const set = (p: Partial<RadioState>) => { st = { ...st, ...p }; subs.forEach((f) => f()); };
const keep = (v: boolean) => { try { if (v) sessionStorage.setItem(KEEP, "1"); else sessionStorage.removeItem(KEEP); } catch {} };
export const radioIsOn = () => st.on;

function el() {
  if (audio) return audio;
  const a = (audio = new Audio());
  a.preload = "none";
  a.addEventListener("playing", () => set({ wait: false }));
  a.addEventListener("waiting", () => st.on && set({ wait: true }));
  // the connection dropped: join again
  const again = () => { if (!st.on) return; set({ wait: true }); clearTimeout(retry); retry = setTimeout(() => st.on && join(), 3000); };
  a.addEventListener("ended", again);
  a.addEventListener("error", again);
  // stopped from outside the site: a phone call, headphones pulled out, the lock screen
  a.addEventListener("pause", () => { if (st.on && !a.ended && !a.error) radioOff(); });
  return a;
}
function join(auto = false) {
  const a = el();
  a.src = `${STREAM}?t=${Date.now()}`;
  a.play().catch((e) => {
    // after a full page load the browser may ask for a tap first
    if (e?.name === "NotAllowedError") { set({ on: false, wait: false, blocked: auto }); if (!auto) keep(false); }
  });
}
export function radioOn(auto = false) {
  set({ on: true, wait: true, blocked: false });
  keep(true);
  join(auto);
  if ("mediaSession" in navigator && "MediaMetadata" in window) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: st.now || "רדיו לילדים", artist: "Myostudio", artwork: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] });
    try { navigator.mediaSession.setActionHandler("play", () => radioOn()); navigator.mediaSession.setActionHandler("pause", radioOff); } catch {}
  }
}
export function radioOff() {
  clearTimeout(retry);
  const was = st.on;
  set({ on: false, wait: false, blocked: false });
  keep(false);
  if (audio && was) { audio.pause(); audio.removeAttribute("src"); audio.load(); }
}
export const radioToggle = () => (st.on ? radioOff() : radioOn());
/** Something else is about to sound (a card's preview, a recording): the radio makes room. */
export const radioQuiet = () => { if (st.on) radioOff(); };
export function radioResume() {
  try { if (!st.on && sessionStorage.getItem(KEEP)) radioOn(true); } catch {}
}
/** What is on the air now, and how many are listening. */
export async function radioStatus() {
  try {
    let s = (await (await fetch(`${BASE}/status-json.xsl`, { cache: "no-store" })).json()).icestats?.source;
    if (Array.isArray(s)) s = s[0];
    const now = s?.title || "";
    if (st.on && now !== st.now && "mediaSession" in navigator && navigator.mediaSession.metadata) navigator.mediaSession.metadata.title = now || "רדיו לילדים";
    set({ air: !!s, now, listeners: Number(s?.listeners) || 0 });
  } catch { set({ air: null, now: "", listeners: 0 }); }
}
export const useRadio = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => st, () => OFF);
