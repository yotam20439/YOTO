import { headers } from "next/headers";
import { pageLang } from "./lang";

const HEB = /[֐-׿]/g;
const LAT = /[A-Za-z]/g;

/** A card is Hebrew content when its name and track names are mostly Hebrew letters (the description doesn't count: sharers write it in Hebrew). */
export function isHebrewContent(e: { title?: string; tracks?: { title?: string }[] | null; preview?: { title?: string }[] | null }): boolean {
  const text = [e.title || "", ...(e.tracks || e.preview || []).slice(0, 12).map((t) => t.title || "")].join(" ");
  const he = text.match(HEB)?.length || 0;
  const la = text.match(LAT)?.length || 0;
  return he > la;
}

/**
 * Visitors from outside Israel who use the site in English see only the cards in their language.
 * The country comes from Vercel (x-vercel-ip-country). Someone abroad who switches the site to Hebrew sees everything,
 * and so does a visit with no country (local runs) unless DEMO_COUNTRY is set.
 */
export async function hideHebrew(): Promise<boolean> {
  const h = await headers();
  const country = (process.env.DEMO_COUNTRY || h.get("x-vercel-ip-country") || "").toUpperCase();
  if (!country || country === "IL") return false;
  const { lang } = await pageLang();
  return lang === "en";
}
