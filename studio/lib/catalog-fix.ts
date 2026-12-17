import { one, q } from "./db";

/**
 * A one-time tidy of the library's shelf, asked for by the admin on 17 Dec 2026, after a review of the catalog.
 * It changes only the shared shelf (the `library` table): nothing in anyone's own cards, jobs or Yoto players is touched,
 * and a card hidden here stays on every player that already has it. Before any change the whole shelf is copied to
 * `library_backup_17dec`, so every row can be put back exactly as it was.
 */
const KEY = "catalog_fix_17dec";

// duplicates and partial copies of Squirrel and Rabbit (the full 1-100 card and the newest-episodes card stay), and a mix of adult pop songs
const HIDE = ["l_b2KYDtEm0yONz3B5", "l_7iugR_-SegXeCcHg", "l_iL8FIRzAnHHwuVuh", "l_4zqdv5dV-eTiJOHN", "l_Wq3VTa5NdiyVJ94S"];
// cards whose episodes go oldest first by their episode number
const BY_EPISODE = ["l_IlrU_rRhASmampQQ", "l_0Eg2FS0H-Uc_cr3A"];
// promo tracks that aren't episodes
const DROP: Record<string, RegExp> = {
  "l_cqesqKbPrsmdJZPW": /now available/i,
  "l_jV4-x5m2_5gztELc": /^introducing:/i,
};
const AGES: Record<string, string[]> = {
  "l_h2Out3TfPxm9SrQv": ["0-2", "2-3"], // 100 first songs
  "l_7_kiEtoSuUIt3aZa": ["0-2", "2-3"], // Hebrew classics for toddlers
  "l_ZMXMGuAR_-17zXGi": ["3-6", "6-9"], // nature secrets
  "l_shmil_shmila": ["3-6", "6-9"],
  "l_xXMvauIPsP6G3GqM": ["3-6", "6-9"], // one story and enough
  "l_d6nKP-wmjWp9YkvI": ["2-3", "3-6"], // Pip and Posy
  "l__epBL-mzGEra-FsO": ["2-3", "3-6"], // Hanukkah songs
  "l_SsddgV9K_ydr2iL8": ["2-3", "3-6"], // autumn and Hanukkah
  "l_EHOfYiOxtG97OGto": ["3-6", "6-9"], // Saturday morning
  "l_0Eg2FS0H-Uc_cr3A": ["3-6", "6-9"],
  "l_IlrU_rRhASmampQQ": ["2-3", "3-6"],
  "l_GNTBsxd7_LTfnxs-": ["0-2", "2-3", "3-6", "6-9"], // classical music
  "l_jEkhMNk_zLJbYxKz": ["0-2", "2-3", "3-6"],
  "l_UK_lwKjgHG9PHUSq": ["0-2", "2-3", "3-6"],
  "l__K0x2uNBys37EmTr": ["2-3", "3-6"],
  "l_cqesqKbPrsmdJZPW": ["2-3", "3-6"],
  "l_jV4-x5m2_5gztELc": ["2-3", "3-6"],
};
const ABOUT: Record<string, (eps: number[]) => string> = {
  "l_IlrU_rRhASmampQQ": (e) => (e.length ? `פרקים ${Math.min(...e)}-${Math.max(...e)}, מהישן לחדש. את פרקים 1-100 יש בכרטיס "סנאי וארנב".` : ""),
};

/** Cleaner track names: file and video leftovers out, cut-off catalogue numbers off, underscores back to punctuation. */
function cleanTitle(id: string, t: string): string {
  let s = t;
  if (id === "l_d6nKP-wmjWp9YkvI") { // Pip and Posy
    s = s.replace(/_MP3$/i, "").replace(/ספריית אבא/g, "").replace(/מאת אקסל שפלר/g, "")
      .replace(/הקראת סיפור|שעת סיפור לילדים|סיפור לפני השינה|סיפור ילדים/g, "")
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, "").replace(/\s*-\s*/g, " - ").replace(/\s+/g, " ").replace(/[\s-]+$/, "").trim();
  }
  if (id === "l_SsddgV9K_ydr2iL8") { // autumn and Hanukkah
    s = s.replace(/\s*-\s*(סרטון אנימציה קסום לילדים|שירי חנוכה לילדים|משחק מוזיקלי לכבוד הסתיו|סתיו לילדים|ילד מוזיקה)/g, "").replace(/\s+/g, " ").trim();
  }
  if (id === "l_GNTBsxd7_LTfnxs-") { // classical music
    s = s.replace(/^\d+\s*-\s*/, "").replace(/_\s*([^_]+?)\s*_/g, "\"$1\"").replace(/_\s/g, ": ").replace(/(,\s*D|\s+(No|no|Op))$/, "").trim();
  }
  return s || t;
}

const arr = (v: any) => (v == null ? null : typeof v === "string" ? JSON.parse(v) : v);
const epNo = (t: string) => { const m = /פרק\s*(\d+)/.exec(t) || /\b(\d{1,3})\b/.exec(t); return m ? Number(m[1]) : -1; };

export async function catalogFix(): Promise<string | null> {
  if (await one("select 1 from kv where k=$1", [KEY])) return null;
  // the backup first: a full copy of the shelf, made once
  await q("create table if not exists library_backup_17dec as select * from library");
  const backed = Number((await one("select count(*)::int as n from library_backup_17dec"))?.n || 0);
  const total = Number((await one("select count(*)::int as n from library"))?.n || 0);
  if (!backed || backed < total) throw new Error(`catalog fix: backup has ${backed} of ${total} rows, nothing changed`);
  if (!(await one("insert into kv(k,v) values($1,$2) on conflict (k) do nothing returning v", [KEY, Date.now()]))) return null;
  const log: string[] = [`backup ${backed} rows`];

  const hidden = await q("update library set hidden=true, hidden_by='hide' where id = any($1::text[]) and not hidden returning id", [HIDE]);
  log.push(`hidden ${hidden.length}`);

  const ids = [...new Set([...BY_EPISODE, ...Object.keys(DROP), "l_d6nKP-wmjWp9YkvI", "l_SsddgV9K_ydr2iL8", "l_GNTBsxd7_LTfnxs-"])];
  for (const id of ids) {
    const r = await one("select id, tracks, stored, about from library where id=$1", [id]);
    const tracks: any[] | null = arr(r?.tracks);
    if (!r || !tracks?.length) continue;
    const stored: any[] = arr(r.stored) || [];
    // saved audio copies line up with the tracks; when they don't, they go along by title
    let pairs = tracks.map((t, i) => ({ t, s: stored.length === tracks.length ? stored[i] : stored.find((x) => x.title === t.title) }));
    if (DROP[id]) pairs = pairs.filter((p) => !DROP[id].test(String(p.t.title || "")));
    if (BY_EPISODE.includes(id)) pairs = [...pairs].sort((a, b) => epNo(String(a.t.title)) - epNo(String(b.t.title)));
    pairs = pairs.map((p) => { const title = cleanTitle(id, String(p.t.title || "")); return { t: { ...p.t, title }, s: p.s ? { ...p.s, title } : p.s }; });
    const nextStored = stored.length ? pairs.map((p) => p.s).filter(Boolean) : null;
    const eps = pairs.map((p) => epNo(String(p.t.title))).filter((n) => n > 0);
    const about = ABOUT[id] ? ABOUT[id](eps) || r.about : r.about;
    await q("update library set tracks=$2::jsonb, stored=$3::jsonb, stored_bytes=$4, about=$5, updated_at=$6 where id=$1",
      [id, JSON.stringify(pairs.map((p) => p.t)), nextStored ? JSON.stringify(nextStored) : null, (nextStored || []).reduce((a: number, s: any) => a + Number(s?.bytes || 0), 0), about || "", Date.now()]);
    log.push(`${id}: ${tracks.length}->${pairs.length} tracks`);
  }

  for (const [id, ages] of Object.entries(AGES)) await q("update library set ages=$2::jsonb where id=$1", [id, JSON.stringify(ages)]);
  log.push(`ages ${Object.keys(AGES).length}`);
  const out = log.join("; ");
  console.log("catalog fix", out);
  return out;
}
