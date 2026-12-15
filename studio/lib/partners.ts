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
  fromFeed?: boolean;     // no earlier library cards: the card is made once from the feed itself (episodes in the feed's order)
  draft?: boolean;        // made but not published yet (waiting for the creator's approval): the page, the card and the
                          // library strip stay off the site, and only a preview link (or the admin) shows them
  since?: string;         // the day it went up on the site (YYYY-MM-DD): a "חדש!" mark on its strip for NEW_DAYS
  announce?: string;      // when published: one home-page post (a "חדש!" card in everyone's feed) with this text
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
  {
    slug: "shmil-shmila",
    name: "שמיל ושמילה",
    by: "קובי בלום (סבא קובי)",
    about: [
      "שמיל ושמילה הוא פודקאסט לילדים שבו כל פרק יוצא להרפתקה חדשה. יחד נגלה מדינות, תרבויות, מקומות קסומים, סיפורי פנטזיה, בעלי חיים, היסטוריה ועוד – דרך סיפורים מרתקים שמעודדים סקרנות, דמיון ואהבת הלמידה.",
      "מתאים לילדים בגילאי 4–10 ולכל המשפחה.",
    ],
    site: "https://open.spotify.com/show/033egbJn21VdY9wRo66w9H",
    siteLabel: "להאזנה לשמיל ושמילה בספוטיפיי",
    match: /^שמיל ושמילה$/,
    matchSql: "שמיל ושמילה",
    entryId: "l_shmil_shmila",
    feed: "https://anchor.fm/s/112718118/podcast/rss",
    fromFeed: true,
    since: "2026-12-14", // Kobi approved the card and the page by mail on Dec 14
    announce: "הרפתקאות של שמיל ושמילה מאת קובי בלום (סבא קובי): מדינות, תרבויות, בעלי חיים, היסטוריה ופנטזיה, לילדים בני 4 עד 10. עכשיו גם ככרטיס Yoto בספרייה, ופרקים חדשים נכנסים אליו לבד.",
  },  {
    slug: "yaldei-teva",
    name: "ילדי טבע",
    by: "עמרי גלבר",
    about: [
      "ילדי טבע - פודקאסט לילדים בנושא טבע וגיאוגרפיה. בשפה פשוטה אך מאתגרת.",
      "להאזנה משפחתית (מומלץ ברכב). נכתב לגילאי 4+ וגם להורים :)",
    ],
    site: "https://omryg.podbean.com/",
    siteLabel: "לעמוד הפודקאסט ילדי טבע",
    match: /^ילדי טבע$/,
    matchSql: "ילדי טבע",
    entryId: "l_yaldei_teva",
    feed: "https://feed.podbean.com/omryg/feed.xml",
    fromFeed: true,
    draft: true, // until Omri approves the card and the page
  },
];

/** The partners shown on the site (drafts wait for the creator's approval), the newest first. */
export const LIVE_PARTNERS = PARTNERS.filter((p) => !p.draft).sort((a, b) => (b.since || "").localeCompare(a.since || ""));

/** A "חדש!" mark for a partner that went up on the site in the last NEW_DAYS days. */
export const NEW_DAYS = 21;
export const isNewPartner = (p: Partner, now = Date.now()) => !!p.since && now - Date.parse(`${p.since}T00:00:00Z`) < NEW_DAYS * 864e5;

export const partnerBySlug = (slug: string) => PARTNERS.find((p) => p.slug === slug) || null;
export const partnerForTitle = (title: string) => LIVE_PARTNERS.find((p) => p.match.test(String(title || ""))) || null;

export const partnerByEntry = (id: string) => PARTNERS.find((p) => p.entryId === id) || null;
export const partnerByFeed = (url: string) => PARTNERS.find((p) => p.feed && p.feed === url) || null;

/** A draft partner's preview link: a random key kept in the database (not in this public code), made with its card. */
export async function previewKey(p: Partner): Promise<string | null> {
  const { one } = await import("./db");
  const r = await one("select v from kv where k=$1", [`partner_preview_${p.slug}`]).catch(() => null);
  return r ? Number(r.v).toString(36) : null;
}
export async function previewOk(p: Partner | null, key?: string | null): Promise<boolean> {
  if (!p?.draft || !key) return false;
  const k = await previewKey(p);
  return !!k && k === key;
}

const key = (t: string) => String(t || "").replace(/["'״׳`]/g, "").replace(/\s+/g, " ").trim();

/**
 * Once per partner: its library cards become one card, in the creator's order (from \`order\` and \`bonus\`),
 * fed from the podcast's own episodes. The old copies of the audio are let go: the card's tracks are the feed's
 * own links, so a new episode can be added at any time. Run from the background watch.
 */
export async function arrangePartners() {
  const { one, q } = await import("./db");
  for (const p of PARTNERS) if (p.fromFeed) await makeFromFeed(p).catch((e) => console.error("partner make", p.slug, e));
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

/**
 * A partner with no earlier cards: its library card is made once from the feed (all episodes, newest first, as in the feed),
 * with an official Yoto icon for each episode and a drawn cover, owned by the site's owner: a plain library card like the rest.
 * While the partner is a draft the card is hidden (hidden_by 'hide', so the clean-up of hidden cards leaves it) and a preview
 * key is made for its page. Once the draft mark is taken off in the code, the card comes out of hiding, once.
 */
async function makeFromFeed(p: Partner) {
  if (!p.entryId || !p.feed) return;
  const { one, q } = await import("./db");
  const have = await one("select id, hidden, hidden_by from library where id=$1", [p.entryId]);
  if (!have) {
    const owners = (process.env.ADMIN_EMAILS || "").toLowerCase().split(/[,\s]+/).filter(Boolean);
    const owner = await one("select id from users where lower(email) = any($1::text[]) order by created_at limit 1", [owners]);
    if (!owner) return;
    const { resolveSource } = await import("./sources");
    const res = await resolveSource(p.feed);
    const items = res.kind === "online" ? res.items.filter((x) => !(p.skip && p.skip.test(x.title))).slice(0, 100) : [];
    if (!items.length) { console.error("partner make: empty feed", p.slug); return; }
    const { publicIcons, chooseOfficial } = await import("./yoto-icons");
    const icons = chooseOfficial(items.map((x) => x.title), p.name, await publicIcons(owner.id).catch(() => []));
    const tracks = items.map((x, i) => ({ title: x.title, url: x.url, duration: Math.round(x.duration || 0), kind: "online", ...(icons[i] ? { icon: `y:${icons[i]!.id}` } : {}) }));
    const { drawCover } = await import("./library");
    const { pickTheme } = await import("./art");
    // the podcast's own picture from its feed: the podcast-picture cover, like the library's other podcast cards
    const { artBytes } = await import("./podcast-art");
    const artUrl = res.kind === "online" ? res.image || null : null;
    const art = await artBytes(artUrl).catch(() => null);
    const theme = art ? "podcast" : pickTheme(`${p.name} ${p.about.join(" ")}`);
    const cover = await drawCover(p.name, theme, tracks.map((t: any) => t.icon).filter(Boolean).slice(0, 9), tracks.map((t) => t.title), null, art).catch(() => null);
    await q(`insert into library(id, owner, title, about, theme, cover_png, tracks, links, hidden, hidden_by, pick, store_state, art, art_checked, updated_at)
             values($1,$2,$3,'',$4,$5,$6::jsonb,$7::jsonb,$8,$9,false,'none',$10,$11,$12) on conflict (id) do nothing`,
      [p.entryId, owner.id, p.name, theme, cover, JSON.stringify(tracks), JSON.stringify([p.feed]), !!p.draft, p.draft ? "hide" : null, art ? artUrl : null, Date.now(), Date.now()]);
  }
  if (p.draft) {
    // the preview link's key: a random number, kept as base 36
    await q("insert into kv(k,v) values($1,$2) on conflict (k) do nothing", [`partner_preview_${p.slug}`, Math.floor(Math.random() * 2 ** 52) + 2 ** 40]);
  } else if (have?.hidden && have.hidden_by === "hide") {
    // published: out of hiding, once (a later hide in the library stays)
    if (await one("insert into kv(k,v) values($1,$2) on conflict (k) do nothing returning v", [`partner_live_${p.slug}_1`, Date.now()])) {
      await q("update library set hidden=false, hidden_by=null, created_at=now(), updated_at=$2 where id=$1", [p.entryId, Date.now()]);
      // a "חדש!" card in everyone's home feed, once
      if (p.announce && (await one("insert into kv(k,v) values($1,$2) on conflict (k) do nothing returning v", [`partner_post_${p.slug}`, Date.now()])))
        await q("insert into posts(title, body, icon, url, audience, in_feed) values($1,$2,'headphones',$3,null,true)", [`חדש! ${p.name} בספרייה`, p.announce, `/podcasts/${p.slug}`]);
    }
  }
}

/** Daily: each partner's library card gets the podcast's new episodes, at the top (newest first, as on their site). */
export async function refreshPartners(): Promise<number> {
  const { one, q } = await import("./db");
  const { resolveSource } = await import("./sources");
  let added = 0;
  for (const p of PARTNERS) {
    if (!p.entryId || !p.feed) continue;
    const r = await one("select tracks from library where id=$1 and (not hidden or $2)", [p.entryId, !!p.draft]);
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
