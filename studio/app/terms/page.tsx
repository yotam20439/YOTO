import Top from "@/components/Top";
import Legal, { Sec } from "@/components/Legal";
import { pageLang } from "@/lib/lang";

export const metadata = { title: "תנאי שימוש – Yoto Studio" };
const MAIL = process.env.CONTACT_EMAIL || "benshalomyotam@gmail.com";

const HE: Sec[] = [
  { h: "השירות", p: ["Yoto Studio הוא שירות חינמי לשימוש אישי ומשפחתי, ליצירת כרטיסים לנגן Yoto מקישורים וקבצים, ולשיתוף כרטיסים עם משפחות אחרות. השירות ניתן כמו שהוא (AS IS), בלי התחייבות שיעבוד תמיד או שכל קישור יצליח. האתר אינו קשור לחברת Yoto ואינו מטעמה. Yoto הוא סימן מסחרי של בעליו."] },
  { h: "מה מותר להעלות ולשתף", li: [
    ["רק תוכן שמותר לכם", "השתמשו רק בתוכן שיש לכם זכות להשתמש בו: פודקאסטים וסיפורים ציבוריים, תוכן שיצרתם בעצמכם, או קבצים שרכשתם לשימוש אישי."],
    ["בספרייה, רק תוכן חופשי לשיתוף", "בספרייה משתפים רק תוכן ציבורי שמותר להפיץ, או תוכן שלכם. אסור לשתף מוזיקה מסחרית, ספרי שמע בתשלום, תוכן מיוטיוב או הקלטות אישיות של ילדים."],
    ["מתאים לילדים", "תוכן בספרייה צריך להתאים לילדים: בלי אלימות קשה, תוכן מיני, שנאה או פרסום."],
  ] },
  { h: "שימוש הוגן", p: ["כדי שהשירות יישאר חינמי לכולם יש מגבלות שימוש יומיות (למשל מספר כרטיסים ושיתופים ביום). אסור לנסות לעקוף את המגבלות, לפרוץ, להעמיס על האתר או להשתמש בו באופן אוטומטי."] },
  { h: "דיווחים והסרה", p: ["אפשר לדווח על כרטיס בספרייה. כרטיס שמקבל כמה דיווחים מוסתר עד בדיקה. מפעיל האתר רשאי להסיר תוכן, להגביל או לחסום משתמש שמפר את התנאים, ולמחוק חשבונות שאינם בשימוש. בעלי זכויות שמצאו תוכן שלהם בספרייה מוזמנים לכתוב ל-" + MAIL + ", והתוכן יוסר."] },
  { h: "האחריות שלכם ושלנו", p: ["אתם אחראים לתוכן שאתם מוסיפים ומשתפים, ולחשבון ה-Yoto שלכם. אנחנו לא אחראים לתוכן של אתרים אחרים, לנזק שנגרם משימוש בשירות או מהפסקה שלו, או לאובדן כרטיסים ונתונים, ככל שהדין מתיר. כדאי לשמור עותק של קבצים חשובים."] },
  { h: "פרטיות", p: ["מה נאסף ולמה מוסבר במדיניות הפרטיות."] },
  { h: "שינויים, דין וקשר", p: ["ייתכן שנעדכן את התנאים. נעדכן את התאריך בראש העמוד, ושימוש בשירות אחרי עדכון הוא הסכמה לתנאים החדשים. על התנאים חלים דיני מדינת ישראל. שאלות: " + MAIL + "."] },
];

const EN: Sec[] = [
  { h: "The service", p: ["Yoto Studio is a free service for personal and family use, for making Yoto player cards from links and files and sharing cards with other families. It's provided as is, with no promise that it always works or that every link succeeds. The site is not affiliated with or endorsed by Yoto; Yoto is a trademark of its owner."] },
  { h: "What you may upload and share", li: [
    ["Only content you may use", "public podcasts and stories, content you made yourself, or files you bought for personal use."],
    ["In the library, only content free to share", "public content that may be passed on, or your own. Don't share commercial music, paid audiobooks, YouTube content or personal recordings of children."],
    ["Suitable for children", "library content must suit children: no graphic violence, sexual content, hate or advertising."],
  ] },
  { h: "Fair use", p: ["To keep the service free for everyone there are daily limits (for example how many cards and shares a day). Don't try to get around the limits, break in, overload the site or use it automatically."] },
  { h: "Reports and removal", p: [`You can report a library card; a card with several reports is hidden until checked. The site operator may remove content, limit or block a user who breaks these terms, and delete unused accounts. Rights holders who find their content in the library may write to ${MAIL}, and it will be removed.`] },
  { h: "Responsibility", p: ["You're responsible for the content you add and share, and for your Yoto account. As far as the law allows, we're not responsible for other sites' content, for damage from using the service or from it stopping, or for lost cards and data. Keep a copy of important files."] },
  { h: "Privacy", p: ["What we collect and why is explained in the privacy policy."] },
  { h: "Changes, law and contact", p: [`We may update these terms and will update the date at the top; using the service after an update means you accept the new terms. Israeli law applies. Questions: ${MAIL}.`] },
];

export default async function Terms() {
  const { lang } = await pageLang();
  return (<><Top />{lang === "en"
    ? <Legal lang="en" title="Terms of use" updated="Last updated: 2 December 2026" intro="The rules for using Yoto Studio, in short and plain words." secs={EN} />
    : <Legal lang="he" title="תנאי שימוש" updated="עודכן לאחרונה: 2 בדצמבר 2026" intro="הכללים לשימוש ב-Yoto Studio, בקצרה ובמילים פשוטות." secs={HE} />}</>);
}
