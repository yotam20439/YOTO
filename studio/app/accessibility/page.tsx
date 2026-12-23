import Top from "@/components/Top";
import Legal, { Sec } from "@/components/Legal";
import { pageLang } from "@/lib/lang";
import { OPERATOR } from "@/lib/operator";

export const metadata = { title: "הצהרת נגישות – Myostudio" };
const MAIL = OPERATOR.email;

// Says only what was built and checked (23 Dec 2026). When accessibility changes, update the text and the date.
const HE: Sec[] = [
  { h: "מה עשינו", p: ["אנחנו רוצים שכל הורה יוכל להכין כרטיסים באתר, גם עם מוגבלות. עבדנו לפי הדרישות של התקן הישראלי ת\"י 5568 ברמת AA, המבוסס על הנחיות WCAG 2.0."], li: [
    ["מקלדת", "אפשר לעבור בין הקישורים, הכפתורים והשדות עם Tab, עם סימון ברור של המקום שבו נמצאים. בתחילת כל עמוד יש קישור \"דילוג לתוכן\". חלונות קופצים נסגרים ב-Escape, ואת סדר הרצועות אפשר לשנות עם החצים."],
    ["קורא מסך", "לשדות, לכפתורים ולחלונות יש שמות, הודעות שגיאה מוקראות כשהן מופיעות, והכותרות מסודרות לפי הנושאים בעמוד."],
    ["צבעים וגודל", "לטקסט בכפתורים ובעמודים יש ניגודיות מספקת, ואפשר להגדיל את התצוגה בדפדפן."],
    ["תנועה", "אפשר לעצור את האנימציות בקישור \"עצירת אנימציות\" בתחתית כל עמוד. מי שביקש במכשיר להפחית תנועה מקבל את זה לבד."],
    ["סרגל נגישות", "כפתור הנגישות בצד ימין של המסך פותח סרגל עם: התאמה לקורא מסך (מסתיר קישוטים ועוצר תנועה), ניווט מקלדת (סימון בולט של המקום שבו נמצאים וקישור דילוג גלוי), חסימת הבהובים, גופן קריא, הדגשת קישורים, ניגודיות בהירה, ניגודיות כהה, גווני אפור והגדלת טקסט עד 150%. הבחירה נשמרת בדפדפן, ו\"ביטול נגישות\" מחזיר הכל. אפשר להסתיר את הכפתור, ולפתוח את הסרגל שוב בקישור \"סרגל נגישות\" בתחתית כל עמוד."],
  ] },
  { h: "איך בדקנו", p: ["ב-23 בדצמבר 2026 בדקנו את העמודים העיקריים בכלי אוטומטי ובמעבר עם מקלדת, בדפדפן Chrome. עוד לא נעשתה בדיקה עם קורא מסך או בדיקה של מומחה נגישות, ולכן ייתכן שיש בעיות שלא מצאנו."] },
  { h: "מה עוד לא נגיש", li: [
    ["דוגמאות האזנה", "לקטעי ההאזנה הקצרים בספרייה אין תמלול. לכל כרטיס יש שם ורשימת רצועות בטקסט, ולרוב גם תיאור."],
    ["תוכן של משתמשים ויוצרים אחרים", "שמות, תיאורים ותמונות של כרטיסים נכתבים על ידי מי ששיתף אותם, ואנחנו לא עורכים את כולם. באתר באנגלית חלק מהם נשארים בעברית."],
    ["אתרים אחרים", "חיבור החשבון נעשה באתר של Yoto, והתמיכה באפליקציית Bit. הנגישות שלהם לא בשליטתנו."],
  ] },
  { h: "נתקלתם בבעיה?", p: [`כתבו ל${OPERATOR.he}, שמפעיל את האתר: ${MAIL}. כדאי לציין באיזה עמוד זה קרה, מה ניסיתם לעשות, ובאיזה מכשיר, דפדפן או עזר נגישות אתם משתמשים. נתקן את מה שאפשר בהקדם, ובינתיים ננסה לעזור לכם לעשות את הפעולה בדרך אחרת.`] },
];

const EN: Sec[] = [
  { h: "What we've done", p: ["We want every parent to be able to make cards here, including parents with disabilities. We worked to the requirements of Israeli Standard 5568 at level AA, which is based on WCAG 2.0."], li: [
    ["Keyboard", "You can move between links, buttons and fields with Tab, with a clear mark showing where you are. Every page starts with a \"Skip to content\" link. Popups close with Escape, and the arrow keys change the order of tracks."],
    ["Screen readers", "Fields, buttons and popups have names, error messages are announced when they appear, and headings follow the topics on the page."],
    ["Colours and size", "Text on buttons and pages has enough contrast, and you can zoom in with your browser."],
    ["Motion", "You can stop the animations with the \"Stop animations\" link at the foot of every page. If your device is set to reduce motion, it happens by itself."],
    ["Accessibility toolbar", "The accessibility button on the right side of the screen opens a toolbar with: screen reader mode (hides decorations and stops motion), keyboard navigation (a strong mark of where you are and a visible skip link), stop flashing, readable font, highlighted links, light contrast, dark contrast, grayscale, and text up to 150%. Your choice is kept in your browser, and \"Reset all\" undoes everything. You can hide the button and open the toolbar again from the \"Accessibility toolbar\" link at the foot of every page."],
  ] },
  { h: "How we checked", p: ["On 23 December 2026 we checked the main pages with an automatic tool and by keyboard, in Chrome. The site hasn't yet been tested with a screen reader or by an accessibility expert, so there may be problems we haven't found."] },
  { h: "What isn't accessible yet", li: [
    ["Listening samples", "The short samples in the library have no transcript. Every card has its name and track list as text, and usually a description too."],
    ["Content from other users and creators", "Card names, descriptions and pictures are written by whoever shared them, and we don't edit them all. In the English site, some of them stay in Hebrew."],
    ["Other websites", "Connecting your account happens on Yoto's site, and support payments in the Bit app. We don't control how accessible they are."],
  ] },
  { h: "Found a problem?", p: [`Write to ${OPERATOR.en}, who runs the site: ${MAIL}. It helps to say which page it was, what you were trying to do, and which device, browser or assistive tool you use. We'll fix what we can as soon as we can, and meanwhile try to help you do it another way.`] },
];

export default async function Accessibility() {
  const { lang } = await pageLang();
  return (<><Top />{lang === "en"
    ? <Legal lang="en" title="Accessibility" updated="Last updated: 23 December 2026" intro="What we've done to make Myostudio accessible, what isn't accessible yet, and how to reach us." secs={EN} />
    : <Legal lang="he" title="הצהרת נגישות" updated="עודכן לאחרונה: 23 בדצמבר 2026" intro="מה עשינו כדי ש-Myostudio יהיה נגיש, מה עוד לא נגיש, ואיך פונים אלינו." secs={HE} />}</>);
}
