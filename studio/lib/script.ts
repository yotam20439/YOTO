/** How a studio script is cut into parts (shared by the page, for a live preview, and the server). */
export type Segment = { title: string; text: string };
export const MAX_SEG = 4800;

/**
 * A script becomes parts: a line of "---" starts a new part, a line "## name" names it.
 * Lines starting with 🎵 are notes for the music and are not read aloud. A part over 4,800 characters
 * is split at a blank line, since ElevenLabs reads at most 5,000 at once.
 */
export function splitScript(script: string): Segment[] {
  const parts: Segment[] = [];
  for (const block of String(script || "").replace(/\r/g, "").split(/^\s*-{3,}\s*$/m)) {
    let title = "";
    const lines = block.split("\n").filter((l) => {
      const t = l.trim();
      if (/^#{1,3}\s+/.test(t)) { if (!title) title = t.replace(/^#+\s+/, "").trim(); return false; }
      return !t.startsWith("🎵");
    });
    const text = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    if (!text) continue;
    if (text.length <= MAX_SEG) { parts.push({ title, text }); continue; }
    let cur = "";
    for (const para of text.split(/\n\s*\n/)) {
      if (cur && cur.length + para.length + 2 > MAX_SEG) { parts.push({ title, text: cur }); cur = ""; title = title ? `${title} (המשך)` : ""; }
      cur = cur ? `${cur}\n\n${para}` : para.slice(0, MAX_SEG);
    }
    if (cur) parts.push({ title, text: cur });
  }
  return parts.slice(0, 20).map((p, i) => ({ title: (p.title || `חלק ${i + 1}`).slice(0, 80), text: p.text }));
}

