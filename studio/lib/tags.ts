/** Topics for the library. A card's owner or the admin picks them; otherwise they're guessed from the card's words. */
export const TAGS = [
  { id: "stories", label: "📖 סיפורים" },
  { id: "songs", label: "🎵 שירים" },
  { id: "sleep", label: "🌙 שינה ורוגע" },
  { id: "holidays", label: "🕎 חגים ומסורת" },
  { id: "learn", label: "🔬 לומדים ומגלים" },
  { id: "english", label: "🔤 באנגלית" },
] as const;
export type TagId = (typeof TAGS)[number]["id"];
export const isTag = (x: any): x is TagId => TAGS.some((t) => t.id === x);

const RULES: [TagId, RegExp][] = [
  ["stories", /סיפור|סיפורים|מעשה|אגד|הקראה|ספרי|story|stories|tales|audiobook/i],
  ["songs", /שיר|שירים|זמר|ניגון|מוזיק|פזמון|song|songs|music|sing|nursery rhyme/i],
  ["sleep", /שינה|לילה טוב|ערש|מדיטצי|נרדמ|להירדם|רוגע|מרגיע|bedtime|sleep|lullab|relax|calm|meditat/i],
  ["holidays", /חנוכה|פסח|פורים|שבת|ראש השנה|סוכות|שבועות|בשבט|יום העצמאות|חג|חגים|פרשת|תנ"?ך|תורה|מסורת|hanukkah|chanukah|passover|purim|shabbat/i],
  ["learn", /מדע|ידע|עובד(ה|ות)|למה|לימוד|ללמוד|גילוי|סקרנ|חשבון|אותיות|היסטורי|טבע|חלל|science|learn|facts|curious|history|nature|space|why/i],
  ["english", /english|אנגלית|phonics|\babc\b/i],
];
/** Topics read from a card's words, for cards nobody tagged by hand. A mostly Latin-letter title counts as English. */
export function guessTags(text: string, title = ""): TagId[] {
  const out = RULES.filter(([, re]) => re.test(text)).map(([id]) => id);
  const latin = (title.match(/[a-z]/gi) || []).length, hebrew = (title.match(/[֐-׿]/g) || []).length;
  if (latin > 3 && latin > hebrew * 2 && !out.includes("english")) out.push("english");
  return out;
}
