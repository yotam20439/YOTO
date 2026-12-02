/** Where our providers keep data, read from the running setup (no secrets shown: only the region names). */
const REGIONS: Record<string, [string, string]> = {
  "us-east-1": ["צפון וירג'יניה, ארה\"ב", "Northern Virginia, USA"], "us-east-2": ["אוהיו, ארה\"ב", "Ohio, USA"],
  "us-west-2": ["אורגון, ארה\"ב", "Oregon, USA"], "eu-central-1": ["פרנקפורט, גרמניה", "Frankfurt, Germany"],
  "eu-west-2": ["לונדון, בריטניה", "London, UK"], "ap-southeast-1": ["סינגפור", "Singapore"], "ap-southeast-2": ["סידני, אוסטרליה", "Sydney, Australia"],
  "sa-east-1": ["סאו פאולו, ברזיל", "São Paulo, Brazil"], "eastus2": ["וירג'יניה, ארה\"ב", "Virginia, USA"], "westus3": ["אריזונה, ארה\"ב", "Arizona, USA"],
  "germanywestcentral": ["פרנקפורט, גרמניה", "Frankfurt, Germany"],
};
const VERCEL: Record<string, [string, string]> = {
  iad1: ["וושינגטון די.סי., ארה\"ב", "Washington, D.C., USA"], sfo1: ["סן פרנסיסקו, ארה\"ב", "San Francisco, USA"], fra1: ["פרנקפורט, גרמניה", "Frankfurt, Germany"],
  cdg1: ["פריז, צרפת", "Paris, France"], lhr1: ["לונדון, בריטניה", "London, UK"], arn1: ["שטוקהולם, שוודיה", "Stockholm, Sweden"],
};
const pick = (m: Record<string, [string, string]>, k: string, lang: "he" | "en", fallback: [string, string]) => (m[k] || fallback)[lang === "he" ? 0 : 1];

export function dbWhere(lang: "he" | "en") {
  let host = "";
  try { host = new URL(process.env.DATABASE_URL || "").hostname; } catch {}
  const region = host.match(/(?:^|[.-])((?:us|eu|ap|sa|ca|me)-[a-z]+-\d)(?=[.-])/)?.[1] || host.match(/\.([a-z]+\d?)\.azure\.neon\.tech$/)?.[1] || "";
  return pick(REGIONS, region, lang, ["ארה\"ב", "USA"]);
}
export function hostWhere(lang: "he" | "en") {
  return pick(VERCEL, process.env.VERCEL_REGION || "iad1", lang, VERCEL.iad1);
}
