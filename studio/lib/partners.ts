/**
 * Podcasts whose creators agreed to be on the site, each with its own page (/podcasts/<slug>):
 * a few lines about it in the creator's own words (with their permission), a link to their site,
 * and the podcast's cards from the library (which stay in the library too).
 */
export type Partner = {
  slug: string;
  name: string;
  by: string;
  about: string[];        // from the creator's site, with their permission
  site: string;
  siteLabel: string;
  match: RegExp;          // library entries of this podcast, by title
  matchSql: string;       // the same, for Postgres
  entryId?: string;       // the podcast's one library card: kept in the creator's order, new episodes added daily
  feed?: string;          // where new episodes come from
  skip?: RegExp;          // feed items that aren't episodes (trailers)
  order?: string[];       // the episodes in the creator's order (as on their site), by our titles
  bonus?: string[];       // tracks after the episodes
  retire?: string[];      // older library cards of the podcast, merged into entryId
};

export const PARTNERS: Partner[] = [
  {
    slug: "sodot-hateva",
    name: "סודות הטבע לילדים",
    by: "אילנה דהן",
    about: [
      "בפודקאסט \"סודות הטבע לילדים\" נצא בכל פרק למסע מרתק בעולם הטבע המסתורי, שבו נגלה פתרונות יצירתיים שהטבע מציע לבעיות ואתגרים שאנחנו פוגשים בחיי היום-יום.",
      "האתר מלווה את הפודקאסט ועוסק בביומימיקרי – פיתוחים טכנולוגיים בהשראת הטבע. תמצאו בו פרקים מרתקים על חיות, צמחים ותופעות טבע מופלאות ועל ההשראה שנתנו למדענים לפתח המצאות לטובת האדם והסביבה, וגם קישורים לסרטונים ומשחקים לכל פרק.",
    ],
    site: "https://dahanilana.wixsite.com/sodothateva",
    siteLabel: "לאתר סודות הטבע לילדים",
    match: /סודות הטבע לילדים/,
    matchSql: "סודות הטבע לילדים",
    entryId: "l_ZMXMGuAR_-17zXGi",
    feed: "https://podcasts.apple.com/il/podcast/%D7%A1%D7%95%D7%93%D7%95%D7%AA-%D7%94%D7%98%D7%91%D7%A2-%D7%9C%D7%99%D7%9C%D7%93%D7%99%D7%9D/id1753777258",
    skip: /טריילר|trailer/i,
    // as on her episodes page (newest first, two-part episodes part one first)
    order: [
      "מתי הצב והשריון המעוצב", "רפסודת נמלי האש", "ז'וז'ו בממלכת הצמחים הטורפים", "גוליית - הענק של העכבישים",
      "הסודות המסתתרים בין קורי העכביש", "הסודות השקופים של המדוזה", "סוד הלטאה שרצה על המים", "ג'קי ותיקה במשימה חשאית",
      "האינטרנט הסודי של הפטריות", "הוקוס פוקוס מעץ הקוקוס", "דרקון קומודו - האביר עם שריון הקשקשים", "חנוכיית האורות של הטבע",
      "המסע בעקבות הפסים", "הרפתקה בכוורת", "הבז הנודד במעוף לעתיד", "הווייז הסודי של העטלף", "אפודת המגן של גירית הדבש",
      "הכריש בבגד ים אולימפי - חלק ראשון", "הכריש בבגד ים אולימפי חלק ב'", "הנחש ורובוט החילוץ",
      "האבלון הבנאי וקונכיית הקסמים - חלק ראשון", "האבלון הבנאי וקונכיית הקסמים חלק שני", "השלדג האביר והקטר המהיר",
      "ארון הבגדים של הזיקית", "הפיל והחדק הרובוטי", "מתנת הלוטוס", "הדורבן וקוצי הפלא", "אפקט האצטרובל",
      "סוד הסנפירים של לוויתן הגבנון", "הקוץ והסקוטש", "מפעל המים של החיפושית", "סוד הכנפיים של התנשמת", "ההיפופוטם ומשחת הפלאים",
    ],
    bonus: ["\"ראיון ההשקה של הספר: \"התנשמת המופנמת", "ריאיון שני עם גיבורת הספר: \"התנשמת המופנמת\""],
    retire: ["l_Q0JyTsWIaHl2oKkX"],
  },
];

export const partnerBySlug = (slug: string) => PARTNERS.find((p) => p.slug === slug) || null;
export const partnerForTitle = (title: string) => PARTNERS.find((p) => p.match.test(String(title || ""))) || null;

export const partnerByEntry = (id: string) => PARTNERS.find((p) => p.entryId === id) || null;
export const partnerByFeed = (url: string) => PARTNERS.find((p) => p.feed && p.feed === url) || null;

const key = (t: string) => String(t || "").replace(/["'״׳`]/g, "").replace(/\s+/g, " ").trim();

/**
 * Once per partner: its library cards become one card, in the creator's order (from \`order\` and \`bonus\`),
 * fed from the podcast's own episodes. The old copies of the audio are let go: the card's tracks are the feed's
 * own links, so a new episode can be added at any time. Run from the background watch.
 */
export async function arrangePartners() {
  const { one, q } = await import("./db");
  for (const p of PARTNERS) {
    if (!p.entryId || !p.order?.length) continue;
    if (!(await one("insert into kv(k,v) values($1,$2) on conflict (k) do nothing returning v", [`partner_arranged_${p.slug}_1`, Date.now()]))) continue;
    try {
      const ids = [p.entryId, ...(p.retire || [])];
      const rows = await q("select id, tracks, stored, theme from library where id = any($1::text[])", [ids]);
      const pool = new Map<string, any>();
      for (const r of rows) for (const t of (typeof r.tracks === "string" ? JSON.parse(r.tracks) : r.tracks) || []) if (!pool.has(key(t.title))) pool.set(key(t.title), t);
      const want = [...p.order, ...(p.bonus || [])];
      const missing = want.filter((t) => !pool.has(key(t)));
      if (missing.length) { console.error("partner arrange: missing", p.slug, missing); await q("delete from kv where k=$1", [`partner_arranged_${p.slug}_1`]); continue; }
      const tracks = want.map((t) => pool.get(key(t)));
      // the old copies were saved in the old order: let them go (the tracks' own links are used instead)
      const { drop, storedOf } = await import("./shelf-store");
      for (const r of rows) await drop(storedOf(r).map((s) => s.path)).catch(() => {});
      const main = rows.find((r: any) => r.id === p.entryId);
      const { drawCover } = await import("./library");
      const cover = await drawCover(p.name, main?.theme || null, tracks.map((t: any) => t.icon).filter(Boolean).slice(0, 9), tracks.map((t: any) => t.title)).catch(() => null);
      await q(`update library set title=$2, tracks=$3::jsonb, preview=null, links=$4::jsonb, stored=null, stored_bytes=0, store_state='none',
                 source_card=null, yoto_card=null, updated_at=$5${cover ? ", cover_png=$6" : ""} where id=$1`,
        cover ? [p.entryId, p.name, JSON.stringify(tracks), JSON.stringify([p.feed]), Date.now(), cover] : [p.entryId, p.name, JSON.stringify(tracks), JSON.stringify([p.feed]), Date.now()]);
      if (p.retire?.length) await q("update library set stored=null, stored_bytes=0, store_state='none', hidden=true, hidden_by=null where id = any($1::text[])", [p.retire]);
      // episodes that came out since the cards were made
      await refreshPartners().catch((e) => console.error("partner refresh", e));
    } catch (e) { console.error("partner arrange", p.slug, e); }
  }
}

/** Daily: each partner's library card gets the podcast's new episodes, at the top (newest first, as on their site). */
export async function refreshPartners(): Promise<number> {
  const { one, q } = await import("./db");
  const { resolveSource } = await import("./sources");
  let added = 0;
  for (const p of PARTNERS) {
    if (!p.entryId || !p.feed) continue;
    const r = await one("select tracks from library where id=$1 and not hidden", [p.entryId]);
    if (!r) continue;
    const tracks: any[] = (typeof r.tracks === "string" ? JSON.parse(r.tracks) : r.tracks) || [];
    const urls = new Set(tracks.map((t) => String(t.url))), titles = new Set(tracks.map((t) => key(t.title)));
    let found: { title: string; url: string; duration: number }[] = [];
    try { const res = await resolveSource(p.feed); if (res.kind === "online") found = res.items; } catch (e) { console.error("partner refresh", p.slug, e); continue; }
    const fresh = found.filter((x) => !urls.has(x.url) && !titles.has(key(x.title)) && !(p.skip && p.skip.test(x.title)));
    if (!fresh.length) continue;
    const next = [...fresh.map((x) => ({ title: x.title, url: x.url, duration: Math.round(x.duration || 0) })), ...tracks].slice(0, 100);
    await q("update library set tracks=$2::jsonb, updated_at=$3 where id=$1", [p.entryId, JSON.stringify(next), Date.now()]);
    added += fresh.length;
  }
  return added;
}
