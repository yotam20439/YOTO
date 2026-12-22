import Top from "@/components/Top";
import Legal, { Sec } from "@/components/Legal";
import { pageLang } from "@/lib/lang";
import { dbWhere, hostWhere } from "@/lib/where";

export const metadata = { title: "מדיניות פרטיות – Myostudio" };
export const dynamic = "force-dynamic";
const MAIL = process.env.CONTACT_EMAIL || "benshalomyotam@gmail.com";
const DISCLAIM_HE = "לאתר אין כל קשר לחברות הנזכרות בעמוד הזה, לרבות Yoto Limited, ולסימני המסחר שלהן, והוא אינו פועל מטעמן, בשיתוף איתן או לשם רווח. השם Yoto מופיע רק כדי לתאר עם איזה נגן האתר עובד, והוא סימן מסחר של Yoto Limited.";
const DISCLAIM_EN = "The site has no connection whatsoever with the companies named on this page, including Yoto Limited, or with their trademarks, and it doesn't act on their behalf, with them, or for profit. The name Yoto appears only to describe which player the site works with; it is a trademark of Yoto Limited.";

/** The service that sends the site's emails (only to people who agreed to get them). Named from the setting in use. */
function mailer(lang: "he" | "en"): [string, string][] {
  const smtp = process.env.SMTP_URL || "";
  if (!smtp) return [];
  const gmail = /gmail|google/i.test(smtp);
  const name = gmail ? (lang === "he" ? "Google LLC (ארה\"ב), שירות Gmail" : "Google LLC (USA), the Gmail service") : (lang === "he" ? "ספק שליחת המיילים של האתר" : "the site's email-sending provider");
  return [[name, lang === "he"
    ? "שליחת המיילים של האתר, רק למי שהסכים לקבל אותם: כתובת המייל, השם ותוכן ההודעה עוברים דרכו."
    : "sends the site's emails, only to people who agreed to get them: the email address, the name and the message pass through it."]];
}

/** Who processes data for the site: full company names, where they are, and where the data sits. */
function providers(lang: "he" | "en"): Sec {
  const host = hostWhere(lang), db = dbWhere(lang);
  return lang === "he" ? {
    h: "עם מי המידע משותף, ואיפה הוא נשמר",
    p: ["אנחנו נעזרים בספקים שמעבדים מידע בשבילנו, רק כמה שצריך כדי שהשירות יעבוד. המידע נשמר מחוץ לישראל."],
    li: [
      ["Vercel Inc. (חברה מדלאוור, ארה\"ב)", `אירוח האתר ואחסון קבצים: שמע, כריכות ועותקי הספרייה. השרתים והאחסון: ${host}.`],
      ["Cloudflare, Inc. (ארה\"ב)", "Cloudflare R2: עותקי השמע של כרטיסי הספרייה, כדי שכרטיס ששותף ימשיך לעבוד גם אם מי שיצר אותו מחק אותו. נשמר רק השמע של כרטיסים ששותפו לספרייה, בלי פרטים עליכם."],
      ["Neon, LLC (חברה בקבוצת Databricks, Inc., ארה\"ב)", `מסד הנתונים: החשבונות, הכרטיסים, נתוני השימוש וכל השאר. השרתים: ${db}.`],
      ["Yoto Limited (חברה רשומה באנגליה ובוויילס, מס' 09542062, 124 City Road, לונדון)", "מה שנחוץ כדי ליצור ולערוך כרטיסים בחשבון ה-Yoto שלכם. המידע אצל Yoto Limited כפוף למדיניות הפרטיות שלה."],
      ["Google LLC, Apple Inc. או Mozilla Corporation (ארה\"ב)", "שירות ההתראות של הדפדפן שלכם מעביר את ההתראות, לפי הדפדפן. תוכן ההתראה מוצפן."],
      ["Google LLC (ארה\"ב)", "Google Fonts: הדפדפן טוען את הגופנים של האתר משרתי Google, ולכן Google רואה את כתובת ה-IP שלכם."],
      ["ElevenLabs, Inc. (ארה\"ב)", "הקראה בקול של תסריטים שאנחנו כותבים להפקות של האתר עצמו (למשל מדיטציות שינה). נשלח אליהם רק הטקסט של התסריט, בלי שום מידע עליכם. בכרטיס אישי שביקשתם, התסריט כולל את השם הפרטי של הילד/ה ואת מה שסיפרתם עליו/ה, כפי שנכנס לסיפור, בלי השם, המייל או פרטים אחרים שלכם."],
      ...mailer("he"),
      ["Apple Inc. (ארה\"ב), ואתרי התוכן", "השרת שלנו, ולא הדפדפן שלכם, פונה לאתרים שמהם אתם מבקשים תוכן, ולספריית הפודקאסטים של Apple לחיפוש לפי שם פודקאסט או פרק, בלי פרטים שלכם."],
    ],
  } : {
    h: "Who we share data with, and where it's kept",
    p: ["We use providers that process data for us, only as needed to run the service. The data is kept outside Israel."],
    li: [
      ["Vercel Inc. (a Delaware corporation, USA)", `hosting and file storage: audio, covers and library copies. Servers and storage: ${host}.`],
      ["Cloudflare, Inc. (USA)", "Cloudflare R2: audio copies of library cards, so a shared card keeps working even if its creator deletes it. Only the audio of cards shared to the library is kept there, nothing about you."],
      ["Neon, LLC (part of the Databricks, Inc. group, USA)", `the database: accounts, cards, usage data and the rest. Servers: ${db}.`],
      ["Yoto Limited (registered in England and Wales, no. 09542062, 124 City Road, London)", "what's needed to create and edit cards in your Yoto account; data at Yoto Limited is subject to its privacy policy."],
      ["Google LLC, Apple Inc. or Mozilla Corporation (USA)", "your browser's push service delivers notifications, depending on the browser; their content is encrypted."],
      ["Google LLC (USA)", "Google Fonts: your browser loads the site's fonts from Google's servers, so Google sees your IP address."],
      ["ElevenLabs, Inc. (USA)", "reads aloud scripts we write for the site's own productions (such as bedtime meditations). Only the script's text is sent, nothing about you. For a personal card you asked for, the script includes the child's first name and what you told us about them, as it appears in the story, without your name, email or other details."],
      ...mailer("en"),
      ["Apple Inc. (USA), and content sites", "our server, not your browser, contacts the sites you ask for content from, and Apple's podcast directory to search by podcast or episode name, without your details."],
    ],
  };
}

const HE = (PROVIDERS_HE: Sec): Sec[] => [
  { h: "מי אנחנו", p: [`Myostudio הוא אתר חינמי שמופעל באופן פרטי ואינו מיועד לשימוש מסחרי כלשהו. הוא עוזר להורים ליצור כרטיסים לנגן Yoto מקישורים וקבצים.`, DISCLAIM_HE, `לכל שאלה בנושא פרטיות: ${MAIL}.`] },
  { h: "איזה מידע נאסף, ולמה", li: [
    ["פרטי החשבון", "שם, כתובת מייל וסיסמה. הסיסמה לא נשמרת כמות שהיא, אלא כגיבוב מוצפן (scrypt) שאי אפשר לשחזר ממנו את הסיסמה. משמשים לכניסה, לזיהוי ולתמיכה."],
    ["העדפות", "שפת הממשק, וטווח גילים מועדף לתוכן (למשל 3-6), אם בחרתם. בחירת הטווח אינה חובה, ואיננו אוספים את גיל הילד. הטווח משמש רק כדי להציג קודם כרטיסים שמתאימים לו."],
    ["החיבור לחשבון ה-Yoto", "כשאתם מחברים את חשבון ה-Yoto, חברת Yoto Limited מנפיקה לנו אסימוני גישה ומזהה של החשבון. אנחנו לא מקבלים ולא רואים את סיסמת ה-Yoto. האסימונים נשמרים מוצפנים (AES-256), ומפתח ההצפנה שמור בנפרד ממסד הנתונים. האסימונים משמשים ליצירת כרטיסים בחשבון שלכם, להעלאת שמע, אייקונים וכריכות, לקריאת כרטיסים שלכם לצורך עריכה או שיתוף בספרייה, ולשחזור סיסמה דרך Yoto."],
    ["תוכן שאתם מוסיפים", "קישורים שהדבקתם, קבצי שמע והקלטות שהעליתם, ושמות הכרטיסים, הרצועות, האייקונים והרקעים שבחרתם. קבצים שהעליתם נשמרים זמנית ונמחקים אחרי שהם עולים ל-Yoto, או כשמבטלים. הקישורים נשמרים כדי לבנות את הכרטיס ולעדכן אותו (למשל כשביקשתם מעקב אחרי פרקים חדשים)."],
    ["כרטיסים שייבאתם מאפליקציית Yoto", "כשאתם לוחצים \"סנכרון מ-Yoto\", או מאשרים את ההצעה אחרי החיבור הראשון, אנחנו קוראים מחשבון ה-Yoto את רשימת הכרטיסים שיצרתם בעצמכם (Make Your Own), ולכל כרטיס: שם, כריכה, שמות הרצועות, אייקונים, אורך וגודל של כל רצועה, ומזהה הקובץ אצל Yoto. בחיבור הראשון אנחנו סופרים כמה כרטיסים כאלה יש לכם, כדי להציע את הייבוא. רק כרטיסים שבחרתם לייבא נשמרים אצלנו (בלי קובצי השמע, שנשארים אצל Yoto), כדי שתוכלו לערוך אותם באתר. לחיצה נוספת על הסנכרון מעדכנת אותם לפי מה שיש ב-Yoto. אנחנו לא נוגעים בכרטיסים שלא ייבאתם, ולא בכרטיסים שקניתם. אם תבחרו לשתף כרטיס מיובא בספרייה, יחולו עליו כללי השיתוף של הספרייה: נשמר עותק של השמע כדי שאחרים יוכלו להוסיף אותו, ומפעיל האתר עשוי לבדוק שמותר להפיץ את התוכן."],
    ["הספרייה", "כשאתם משתפים כרטיס בספרייה נשמרים שמו, תיאורו, הכריכה, רשימת הרצועות וקישורי המקור, ועותק של קבצי השמע שלו (עד מגבלת נפח), כדי שמשתמשים אחרים יוכלו להוסיף אותו לנגן שלהם. לכל כרטיס בספרייה יש עמוד ציבורי (שם, תיאור, כריכה ושמות הרצועות) שכל אחד יכול לפתוח, ומנועי חיפוש כמו Google עשויים להציג אותו בתוצאות. הכרטיס, בספרייה ובעמוד הציבורי, מוצג בלי השם והמייל שלכם. נשמרים גם הלבבות שסימנתם, בקשות והצבעות ללוח הבקשות, ודיווחים על כרטיסים. כרטיס עם הקלטות או קבצים שהעליתם בעצמכם משותף רק אחרי שאישרתם שהם שלכם (או שקיבלתם אישור לשתף) ושאין בהם פרטים אישיים. עותק השמע שלו נלקח מהכרטיס בחשבון ה-Yoto שלכם, ומפעיל האתר עשוי להאזין לו כדי לוודא שאין בו פרטים אישיים. כרטיסי מיקס (כרטיס שהרכבתם מרצועות של כרטיסים שלכם) לא נכנסים לספרייה."],
    ["כרטיס אישי (פיילוט)", "הכרטיס האישי ניתן בהזמנה. כשמזמינים אתכם נשמרת ההזמנה, וכשאתם ממלאים את הפרטים נשמרים: השם הפרטי של הילד/ה, טווח גיל, מה הוא/היא אוהב/ת, לאיזה רגע הסיפור ומה שהוספתם, וגם מצב הבקשה. הם משמשים רק לכתיבת הסיפור ולשליחתו ככרטיס לחשבון ה-Yoto שלכם, והכרטיס לא נכנס לספרייה. אפשר לשנות פרטים שעוד לא התחילו להכין, ולבקש מחיקה של כל בקשה במייל. הבקשות נמחקות עם מחיקת החשבון."],
    ["תמיכה באתר", "אם תבחרו לתמוך באתר, התשלום נעשה באפליקציית Bit ובכפוף לתנאים ולמדיניות שלה. אנחנו לא מקבלים ולא שומרים פרטי תשלום. נספרת רק הלחיצה על כפתור התמיכה, כמו כל פעולה אחרת באתר."],
    ["כלי ליוצרי תוכן", "בעמוד ליוצרי פודקאסטים ותוכן מדביקים קישור ציבורי לתוכן, ומקבלים קישור מוכן לשיתוף. אנחנו שומרים את הקישור הציבורי שהודבק ואת מספר הכניסות דרך הקישור שנוצר, כדי לדעת כמה זה עוזר. לא נשמר שם מידע אישי."],
    ["קישורי הקלטה", "כשאתם שולחים למישהו קישור להקלטה (למשל לסבא וסבתא), נשמרים הקישור, מתי נוצר ותוקפו (14 יום). מי שמקליט דרכו לא נרשם לאתר: נשמרים ההקלטה, השם שנתן לה והחתימה שכתב (למשל \"סבתא רחל\"), ורק אתם יכולים לשמוע אותה. ההקלטה משמשת רק כדי שתוסיפו אותה לכרטיס."],
    ["התראות", "אם הפעלתם התראות: כתובת המנוי שהדפדפן נותן, מפתחות ההצפנה שלו וסוג הדפדפן. משמשים רק לשליחת התראות על הכרטיסים שלכם (למשל כשכרטיס מוכן או מחכה לאישור, או כשנשלחה אליכם הקלטה), ופעם בשבוע לעדכון על כרטיסים חדשים בספרייה, אם לא כיביתם אותו בעמוד \"החשבון שלי\". אפשר לבטל בכל רגע בהגדרות הדפדפן."],
    ["מיילים", "אנחנו שולחים מייל רק למי שהסכים לכך: בסימון בהרשמה, בהגדרות החשבון, או בתשובה \"כן\" לשאלה באתר. מה נשלח: מדי פעם מייל קצר, רק כשיש משהו ששווה לשמוע: דברים גדולים וחדשים באתר, לפני שהם מוכרזים לכולם; תזכורת עם כרטיסים מוכנים למי שחיבר Yoto ועוד לא יצר כרטיס; או עדכון חשוב על החשבון או על השירות. אין ניוזלטר ואין עדכונים קבועים במייל: כל ההתנהלות היא באתר ובאפליקציה. בכל מייל יש קישור להסרה בלחיצה אחת, ואפשר גם לבטל בהגדרות החשבון. נשמרים: האם הסכמתם ומתי, ואילו מיילים נשלחו אליכם ומתי (כדי לא לשלוח את אותו מייל פעמיים). מי שלא הסכים לא יקבל מאיתנו מיילים. משתמשים שנרשמו לפני שהייתה האפשרות הזו נשאלים פעם אחת באתר עצמו, בחלון קטן, ונשמרת התשובה."],
    ["נתוני שימוש", "העמודים שבהם ביקרתם, מאיזה אתר או קישור הגעתם, אם הגעתם מטלפון, הפעולות שעשיתם באתר (למשל יצירת כרטיס או הוספה מהספרייה) ומזהה דפדפן אקראי. בזמן שהאתר פתוח נשמרים גם העמוד הנוכחי ומתי נראיתם לאחרונה. משמשים לסטטיסטיקה, לאיתור תקלות ולשיפור האתר."],
    ["אבטחה", "ניסיונות כניסה עם סיסמה שגויה (המייל והזמן), כדי לחסום ניחוש סיסמאות."],
    ["פניות", "כשאתם כותבים לנו, נשמר מה שכתבתם, כולל פרטי התקלה שההודעה ממלאת לבד (מזהה הניסיון והקישורים)."],
  ], p: ["אנחנו לא אוספים אמצעי תשלום, מיקום או אנשי קשר. אנחנו לא שומרים את כתובת ה-IP שלכם, אבל ספקית האירוח שומרת אותה ביומני השרת לזמן קצר. אנחנו לא מוכרים מידע, לא משתמשים בו לפרסום ולא מעבירים אותו למפרסמים."] },
  { h: "עוגיות ואחסון בדפדפן", li: [
    ["ys_session", "שומרת אתכם מחוברים."], ["ys_vid", "מזהה אקראי של הדפדפן, לסטטיסטיקה. נוצר רק אם בחרתם \"מסכים/ה להכל\" בחלון העוגיות."], ["ys_consent", "הבחירה שלכם בחלון העוגיות (הכל או רק הכרחיות), לשנה."], ["ys_lang", "השפה שבחרתם."],
    ["ys_oauth, ys_reset", "זמניות, ל-15 דקות, בזמן חיבור ל-Yoto ושחזור סיסמה."],
    ["אחסון מקומי", "אם הסתרתם את הצעת ההתקנה של האפליקציה, ואילו הודעות כבר ראיתם."],
  ], p: ["העוגיות ys_session, ys_lang, ys_oauth, ys_reset ו-ys_consent הכרחיות לפעולת האתר. את ys_vid אפשר לסרב לה: בחלון העוגיות, או בכל רגע בקישור \"הגדרות עוגיות\" בתחתית כל עמוד. בלעדיה האתר עובד אותו דבר, רק בלי שנדע אם אותו דפדפן חזר.", "אין באתר עוגיות של פרסום או של מעקב מצד שלישי."] },
  PROVIDERS_HE,
  { h: "מי רואה מה", p: ["מי שמפעיל את האתר רואה בעמוד האדמין שמות, מיילים, פעילות, קישורים שנכשלו ומי מחובר כרגע, לצורך תפעול ותמיכה בלבד.", "מנהל האתר יכול לראות כל כרטיס שנוצר באתר, גם כרטיסים שלא שותפו בספרייה. במידה ומתקבלת בקשה להסיר כרטיס עקב הפרת זכויות יוצרים, האתר שומר לעצמו את הזכות להסיר את הכרטיס מהספרייה ומחשבונות המשתמשים במידת הצורך, כולל מחשבון ה-Yoto.", "משתמשים אחרים רואים רק כרטיסי ספרייה ששיתפתם, בלי השם והמייל שלכם, וכמה לבבות והוספות קיבלו. מי שקיבל מכם קישור לכרטיס יכול לראות את הכרטיס.", "בחשבון משפחתי: כל בני המשפחה רואים את השמות של כולם ואת כל הכרטיסים של המשפחה, ומי יצר כל כרטיס. הכרטיסים של בני המשפחה נוצרים בחשבון ה-Yoto של מי שפתח את החשבון המשפחתי, ונשארים שם גם אם מישהו יוצא מהמשפחה או מוחק את החשבון שלו.", "מנהלי האתר יכולים לשלוח התראות ועדכונים לכולם או לקבוצה מסוימת, לפי מדינה, שפה, כמות כרטיסים, דרגה ופעילות באתר. ההתראות נשלחות רק אם הפעלתם אותן, ואפשר לכבות אותן בכל רגע. מנהלי ספרייה שמונו על ידי מפעיל האתר יכולים להסתיר כרטיסים בספרייה ולטפל בדיווחים.", "נמסור מידע לרשויות רק אם נהיה מחויבים לכך לפי דין."] },
  { h: "כמה זמן המידע נשמר", li: [
    ["החשבון והתוכן שלו", "כל עוד החשבון קיים."], ["קבצים שהעליתם", "עד שהם עולים ל-Yoto, או עד שמבטלים."],
    ["הקלטות שנשלחו אליכם", "עד שהן עולות ל-Yoto בכרטיס, או 30 יום אם לא השתמשתם בהן."], ["גיבויים של מסד הנתונים", "3 ימים. כל יום נוצר גיבוי מוצפן (AES-256), ונשמרים 3 האחרונים."], ["ניסיונות כניסה שגויים", "30 יום."], ["מי באתר עכשיו", "7 ימים."], ["נתוני שימוש", "עד 24 חודשים."],
  ], p: ["מחיקת החשבון מוחקת את המשתמש, הכרטיסים שיצרתם באתר, הכרטיסים ששיתפתם בספרייה והעותקים שלהם, הלבבות, הבקשות, ההתראות, ההקלטות שנשלחו אליכם ונתוני השימוש שלכם, ואת החיבור ל-Yoto. הכרטיסים עצמם, כולל כרטיסים שייבאתם מ-Yoto, נשארים בחשבון ה-Yoto שלכם, וכרטיסים שאחרים כבר הוסיפו מהספרייה נשארים אצלם. הגיבויים המוצפנים שלנו מחזיקים עותק עד 3 ימים נוספים, וגיבויים של הספקים עשויים להחזיק עותק לתקופה קצרה נוספת."] },
  { h: "הזכויות שלכם", p: ["אתם יכולים לעיין במידע עליכם, לתקן אותו ולמחוק אותו. את השם והסיסמה אפשר לשנות בעמוד \"החשבון שלי\", ושם אפשר גם למחוק את החשבון. לקבלת עותק של המידע, או לכל בקשה אחרת, כתבו ל-" + MAIL + ". אפשר לנתק את החיבור ל-Yoto בכל רגע, גם מתוך ההגדרות של Yoto."] },
  { h: "ילדים", p: ["השירות מיועד להורים ולמבוגרים. איננו אוספים ביודעין מידע מילדים, וגם לא את גיל הילד, מלבד מה שתבחרו למסור בבקשה לכרטיס אישי: אפשר לבחור, אם רוצים, טווח גילים מועדף לתוכן. אם אתם מקליטים, הימנעו מפרטים מזהים של ילדים, ואל תשתפו בספרייה הקלטות אישיות."] },
  { h: "אבטחה", p: ["החיבור לאתר מוצפן (HTTPS), הסיסמאות נשמרות כגיבוב, אסימוני הגישה ל-Yoto נשמרים מוצפנים, הקבצים נשמרים באחסון פרטי והגישה למידע מוגבלת. אין אבטחה מושלמת, ואם נגלה פגיעה במידע שלכם נודיע לכם כפי שהדין דורש."] },
  { h: "שינויים ויצירת קשר", p: [`אם נשנה את המדיניות נעדכן את התאריך בראש העמוד, ועל שינוי מהותי נודיע באתר. שאלות, בקשות ותלונות: ${MAIL}.`] },
];

const EN = (PROVIDERS_EN: Sec): Sec[] => [
  { h: "Who we are", p: [`Myostudio is a free website, run privately and not meant for any commercial use. It helps parents make cards for the Yoto player from links and files.`, DISCLAIM_EN, `Privacy questions: ${MAIL}.`] },
  { h: "What we collect, and why", li: [
    ["Account details", "Name, email address and password. The password isn't stored as such, only as an encrypted hash (scrypt) that can't be turned back into the password. Used to sign you in, identify you and support you."],
    ["Preferences", "The interface language, and a preferred age range for content (such as 3-6) if you chose one. Choosing a range is optional, and we don't collect a child's age. The range is used only to show matching cards first."],
    ["Your Yoto connection", "When you connect your Yoto account, Yoto Limited issues us access tokens and an id of the account. We never receive or see your Yoto password. The tokens are stored encrypted (AES-256), with the key kept apart from the database. The tokens are used to create cards in your account, upload audio, icons and covers, read your cards to edit them or share them in the library, and recover your password through Yoto."],
    ["Content you add", "Links you paste, audio files and recordings you upload, and the names, icons and backgrounds you choose. Uploaded files are kept temporarily and deleted once they're in Yoto, or when you cancel. Links are kept to build the card and update it (for example when you follow new episodes)."],
    ["Cards you import from the Yoto app", "When you press \"Sync from Yoto\", or accept the offer after you first connect, we read from your Yoto account the list of cards you made yourself (Make Your Own), and for each card: its name, cover, track names, icons, the length and size of each track, and the file's id at Yoto. On the first connection we count how many such cards you have, to offer the import. Only the cards you choose to import are stored with us (without the audio files, which stay at Yoto), so you can edit them on the site. Syncing again updates them from what's in Yoto. We don't touch cards you didn't import, or cards you bought. If you choose to share an imported card in the library, the library's sharing rules apply to it: a copy of the audio is kept so others can add it, and the site's operator may check that the content may be shared."],
    ["The library", "When you share a card in the library we keep its name, description, cover, track list and source links, and a copy of its audio (within a storage limit), so others can add it to their player. Every library card has a public page (name, description, cover and track names) that anyone can open, and search engines such as Google may show it in their results. The card, in the library and on the public page, is shown without your name or email. We also keep the hearts you give, requests and votes on the request board, and reports about cards. A card with recordings or files you uploaded yourself is shared only after you confirm they're yours (or that you have permission to share them) and contain no personal details. Its audio copy is taken from the card in your Yoto account, and whoever runs the site may listen to it to check nothing personal slipped in. Mix cards (a card you put together from tracks of your own cards) never go to the library."],
    ["Personal card (pilot)", "Personal cards are by invitation. When we invite you the invitation is kept, and when you fill in the details we keep: the child's first name, an age range, what they love, the occasion and anything you added, and the request's status. These are used only to write the story and send it as a card to your Yoto account; the card never goes to the library. You can change details nobody started on, and ask by email to delete any request. Requests are deleted with your account."],
    ["Supporting the site", "If you choose to support the site, the payment happens in the Bit app, under its own terms and policy. We don't receive or keep payment details. Only the tap on the support button is counted, like any other action on the site."],
    ["Tool for content creators", "On the page for podcast and content creators you paste a public link to the content and get a ready link to share. We keep the public link that was pasted and how many visits come through the link it made, to know how much it helps. No personal data is kept there."],
    ["Recording links", "When you send someone a recording link (for example to grandparents), we keep the link, when it was made and how long it works (14 days). Whoever records through it doesn't sign up: we keep the recording, the name given to it and the signature they typed (such as \"Grandma Rachel\"), and only you can listen to it. The recording is used only so you can add it to a card."],
    ["Notifications", "If you turn them on: the subscription address your browser gives, its encryption keys and the browser type. Used only to notify you about your cards (for example when a card is ready or waiting for you, or when a recording was sent to you), and once a week about new cards in the library, unless you switched that off on \"My account\". You can turn them off at any time in your browser settings."],
    ["Emails", "We only email people who agreed to it: by ticking the box at sign-up, in the account settings, or by answering \"Yes\" to the question on the site. What we send: once in a while a short email, only when there's something worth hearing: big new things on the site, before they're announced to everyone; a reminder with ready-made cards for someone who connected Yoto and hasn't made a card yet; or an important update about the account or the service. There's no newsletter and no regular updates by email: everything happens on the site and in the app. Every email has a one-click link to stop them, and you can also turn them off in the account settings. We keep whether and when you agreed, and which emails were sent to you and when (so the same email isn't sent twice). Someone who didn't agree won't get emails from us. People who signed up before this option existed are asked once on the site itself, in a small window, and the answer is kept."],
    ["Usage data", "Pages you visit, which site or link you came from, whether you're on a phone, what you do on the site (for example making a card or adding one from the library) and a random browser id. While the site is open we also keep the current page and when you were last seen. Used for statistics, finding problems and improving the site."],
    ["Security", "Sign-in attempts with a wrong password (the email and time), to stop password guessing."],
    ["Messages", "When you write to us we keep what you wrote, including the problem details the message fills in (the attempt's id and links)."],
  ], p: ["We don't collect payment details, location or contacts. We don't store your IP address, though our hosting provider keeps it in server logs for a short time. We don't sell data, use it for advertising or pass it to advertisers."] },
  { h: "Cookies and browser storage", li: [
    ["ys_session", "keeps you signed in."], ["ys_vid", "a random id of the browser, for statistics. Made only if you chose \"Accept all\" in the cookie banner."], ["ys_consent", "your choice in the cookie banner (all or necessary only), for a year."], ["ys_lang", "the language you chose."],
    ["ys_oauth, ys_reset", "temporary, 15 minutes, while connecting Yoto or resetting a password."],
    ["Local storage", "whether you hid the install suggestion, and which notes you've already seen."],
  ], p: ["ys_session, ys_lang, ys_oauth, ys_reset and ys_consent are needed for the site to work. You can refuse ys_vid: in the cookie banner, or at any time with the \"Cookie settings\" link at the foot of every page. Without it the site works the same; we just can't tell that the same browser came back.", "There are no advertising or third-party tracking cookies."] },
  PROVIDERS_EN,
  { h: "Who sees what", p: ["Whoever runs the site sees, on the admin page, names, emails, activity, failed links and who is online, for running the site and support only.", "The site's administrator can see every card created on the site, including cards that weren't shared in the library. If a request is received to remove a card because of a copyright infringement, the site reserves the right to remove the card from the library and from users' accounts as needed, including from their Yoto account.", "Other users see only library cards you shared, without your name or email, and how many hearts and adds they have. Anyone you send a card link to can see that card.", "In a family account, every family member sees everyone's names and all the family's cards, and who made each one. Family members' cards are created in the Yoto account of whoever opened the family account, and stay there even if someone leaves the family or deletes their account.", "The site's admins can send notifications and updates to everyone or to a group, by country, language, number of cards, level and activity on the site. Notifications are sent only if you turned them on, and you can turn them off at any time. Library managers appointed by the site's operator can hide library cards and handle reports.", "We'll disclose data to authorities only when the law requires it."] },
  { h: "How long data is kept", li: [
    ["Your account and its content", "as long as the account exists."], ["Files you upload", "until they're in Yoto, or until you cancel."],
    ["Recordings sent to you", "until they're in Yoto on a card, or 30 days if you don't use them."], ["Database backups", "3 days. An encrypted backup (AES-256) is made every day, and the last 3 are kept."], ["Wrong sign-in attempts", "30 days."], ["Who's online now", "7 days."], ["Usage data", "up to 24 months."],
  ], p: ["Deleting your account deletes your user, the cards you made on the site, the cards you shared in the library and their copies, your hearts, requests, notifications, recordings sent to you and usage data, and the Yoto connection. The cards themselves, including cards you imported from Yoto, stay in your Yoto account, and cards others already added from the library stay theirs. Our encrypted backups keep a copy for up to 3 more days, and providers' backups may keep one for a short while longer."] },
  { h: "Your rights", p: [`You may see, correct and delete your data. You can change your name and password on "My account", and delete the account there. For a copy of your data, or any other request, write to ${MAIL}. You can disconnect Yoto at any time, also from Yoto's own settings.`] },
  { h: "Children", p: ["The service is meant for parents and adults. We don't knowingly collect data from children, nor a child's age, except what you choose to give when asking for a personal card: you may choose, if you like, a preferred age range for content. When recording, avoid details that identify children, and don't share personal recordings in the library."] },
  { h: "Security", p: ["The connection is encrypted (HTTPS), passwords are stored hashed, Yoto access tokens are stored encrypted, files are kept in private storage and access to data is limited. No security is perfect; if we learn of a breach affecting your data we'll tell you as the law requires."] },
  { h: "Changes and contact", p: [`If we change this policy we'll update the date at the top, and announce material changes on the site. Questions, requests and complaints: ${MAIL}.`] },
];

export default async function Privacy() {
  const { lang } = await pageLang();
  return (<><Top />{lang === "en"
    ? <Legal lang="en" title="Privacy policy" updated="Last updated: 22 December 2026" intro="This page explains what Myostudio collects about you, what it's used for, who else gets it and how long it's kept." secs={EN(providers("en"))} />
    : <Legal lang="he" title="מדיניות פרטיות" updated="עודכן לאחרונה: 22 בדצמבר 2026" intro="בעמוד הזה מוסבר איזה מידע Myostudio אוסף עליכם, למה הוא משמש, מי עוד מקבל אותו וכמה זמן הוא נשמר." secs={HE(providers("he"))} />}</>);
}
