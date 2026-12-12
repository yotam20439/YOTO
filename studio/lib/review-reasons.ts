/**
 * The reasons the admin picks from when turning down a card shared to the library. `owner` is what the person who
 * shared it reads, after "כי" (it's told to them, so it's kind and says what to do). "other" takes the admin's own words.
 */
export const REJECT_REASONS: { id: string; label: string; owner: string }[] = [
  { id: "rights", label: "תוכן מסחרי או מוגן בזכויות יוצרים", owner: "נראה שיש בו תוכן מסחרי (שירים, ספרים או סדרות של אחרים), ואת אלה אנחנו לא יכולים לשתף בספרייה" },
  { id: "duplicate", label: "כבר יש בספרייה כרטיס דומה", owner: "כבר יש בספרייה כרטיס דומה מאוד" },
  { id: "personal", label: "אישי מדי (שמות, הקלטות משפחתיות)", owner: "הוא אישי מדי, ומתאים בעיקר למשפחה שלכם" },
  { id: "broken", label: "רצועות לא עובדות או באיכות נמוכה", owner: "חלק מהרצועות לא עובדות או שהאיכות שלהן נמוכה" },
  { id: "kids", label: "לא מתאים לילדים", owner: "התוכן לא מתאים לילדים" },
  { id: "details", label: "חסרים שם ברור או תיאור", owner: "חסרים לו שם ברור או תיאור. אפשר לעדכן אותם ולשתף שוב" },
  { id: "none", label: "בלי לציין סיבה", owner: "" },
  { id: "other", label: "סיבה אחרת (לכתוב בעצמי)", owner: "" },
];

/** The sentence the owner reads for a reason id, or the admin's own words for "other". Empty when no reason is given. */
export function reasonText(id: string | null | undefined, note?: string | null): string {
  if (id === "other") return String(note || "").trim().slice(0, 200);
  return REJECT_REASONS.find((r) => r.id === id)?.owner || "";
}
