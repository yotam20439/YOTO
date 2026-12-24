/**
 * Browsers send here what the page script policy (proxy.ts) would have blocked. Kept only in the server log, short,
 * so the policy can be checked before it is enforced. Nothing is stored, and the answer is always the same.
 */
let seen = 0, windowStart = 0;
export async function POST(req: Request) {
  const now = Date.now();
  if (now - windowStart > 60_000) { windowStart = now; seen = 0; }
  if (++seen > 30) return new Response(null, { status: 204 }); // a flood is dropped, not logged
  const text = (await req.text().catch(() => "")).slice(0, 4000);
  let r: any = {};
  try { const j = JSON.parse(text); r = j["csp-report"] || j[0]?.body || j; } catch {}
  const pick = (k: string, ...alts: string[]) => String([k, ...alts].map((x) => r?.[x]).find(Boolean) || "").slice(0, 200);
  console.warn("csp-report", JSON.stringify({ blocked: pick("blocked-uri", "blockedURL"), directive: pick("violated-directive", "effectiveDirective"), page: pick("document-uri", "documentURL").replace(/\?.*$/, ""), sample: pick("script-sample", "sample") }));
  return new Response(null, { status: 204 });
}
