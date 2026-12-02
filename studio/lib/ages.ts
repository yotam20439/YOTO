/** Age groups for the library: a family picks their kid's, and cards that fit come first. */
export const AGES = [
  { id: "0-2", short: "0-2", label: "0-2 · תינוקות ופעוטות" },
  { id: "2-3", short: "2-3", label: "2-3 · קטנטנים" },
  { id: "3-6", short: "3-6", label: "3-6 · גן" },
  { id: "6-9", short: "6-9", label: "6-9 · כיתות א׳-ג׳" },
] as const;
export type AgeId = (typeof AGES)[number]["id"];
export const isAge = (x: any): x is AgeId => AGES.some((a) => a.id === x);

const RULES: [AgeId, RegExp][] = [
  ["0-2", /פעוטות|מעונות|תינוק|שירי ערש|baby|babies|lullab/i],
  ["2-3", /קטנטנים|פעוטות|toddler/i],
  ["3-6", /(^|[\s(\-–{])גנים|(^|[\s(\-–])(ב|ל)?גן([\s)\-–}]|$)|preschool|kindergarten/i],
  ["6-9", /כיתות|כיתה|בית[\s-]ספר|יסודי|אדם צעיר|סיפור אחד ודי|school/i],
];
/** Ages read from a card's name and text, for cards nobody tagged by hand. */
export function guessAges(text: string): AgeId[] {
  return RULES.filter(([, re]) => re.test(text)).map(([id]) => id);
}
