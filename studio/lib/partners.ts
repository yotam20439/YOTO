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
    site: "https://www.sodothateva.co.il/",
    siteLabel: "לאתר סודות הטבע לילדים",
    match: /סודות הטבע לילדים/,
    matchSql: "סודות הטבע לילדים",
  },
];

export const partnerBySlug = (slug: string) => PARTNERS.find((p) => p.slug === slug) || null;
export const partnerForTitle = (title: string) => PARTNERS.find((p) => p.match.test(String(title || ""))) || null;
