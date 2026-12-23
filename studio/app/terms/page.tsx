import Top from "@/components/Top";
import Legal, { Sec } from "@/components/Legal";
import { pageLang } from "@/lib/lang";
import { OPERATOR } from "@/lib/operator";

export const metadata = { title: "תנאי שימוש – Myostudio" };
const MAIL = OPERATOR.email;

const HE: Sec[] = [
  { h: "השירות", p: ["Myostudio הוא שירות חינמי לשימוש אישי ומשפחתי, ליצירת כרטיסים לנגן Yoto מקישורים וקבצים, ולשיתוף כרטיסים עם משפחות אחרות. האתר מופעל באופן פרטי על ידי יותם בן-שלום ואינו מיועד לשימוש מסחרי כלשהו. השירות ניתן כמו שהוא (AS IS), בלי התחייבות שיעבוד תמיד או שכל קישור יצליח.", "לאתר אין כל קשר לחברת Yoto Limited או לכל חברה אחרת, לסימני המסחר שלהן ו/או לצורכי רווח, והוא אינו פועל מטעמן או בשיתוף איתן. השם Yoto מופיע רק כדי לתאר עם איזה נגן האתר עובד, והוא סימן מסחר של Yoto Limited."] },
  { h: "מה מותר להעלות ולשתף", li: [
    ["רק תוכן שמותר לכם", "השתמשו רק בתוכן שיש לכם זכות להשתמש בו: פודקאסטים וסיפורים ציבוריים, תוכן שיצרתם בעצמכם, או קבצים שרכשתם לשימוש אישי."],
    ["בספרייה, רק תוכן חופשי לשיתוף", "בספרייה משתפים רק תוכן ציבורי שמותר להפיץ, או תוכן שלכם. אסור לשתף מוזיקה מסחרית, ספרי שמע בתשלום, תוכן מיוטיוב או הקלטות אישיות של ילדים."],
    ["מתאים לילדים", "תוכן בספרייה צריך להתאים לילדים: בלי אלימות קשה, תוכן מיני, שנאה או פרסום."],
    ["כרטיס בספרייה הוא ציבורי", "לכל כרטיס בספרייה יש עמוד שכל אחד יכול לפתוח, גם בלי משתמש, ומנועי חיפוש עשויים להציג אותו. השם, התיאור, הכריכה ושמות הרצועות גלויים בו, בלי השם והמייל שלכם."],
  ] },
  { h: "שימוש הוגן", p: ["כדי שהשירות יישאר חינמי לכולם יש מגבלות שימוש יומיות (למשל מספר כרטיסים ושיתופים ביום). אסור לנסות לעקוף את המגבלות, לפרוץ, להעמיס על האתר או להשתמש בו באופן אוטומטי."] },
  { h: "דיווחים והסרה", p: ["אפשר לדווח על כרטיס בספרייה. כרטיס שמקבל כמה דיווחים מוסתר עד בדיקה. מי שמפעיל את האתר רשאי להסיר תוכן, להגביל או לחסום משתמש שמפר את התנאים, ולמחוק חשבונות שאינם בשימוש. בעלי זכויות שמצאו תוכן שלהם בספרייה מוזמנים לכתוב ל-" + MAIL + ", והתוכן יוסר.", "מנהל האתר יכול לראות כל כרטיס שנוצר באתר, גם כרטיסים שלא שותפו בספרייה. במידה ומתקבלת בקשה להסיר כרטיס עקב הפרת זכויות יוצרים, האתר שומר לעצמו את הזכות להסיר את הכרטיס מהספרייה ומחשבונות המשתמשים במידת הצורך, כולל מחשבון ה-Yoto."] },
  { h: "האחריות שלכם ושלנו", p: ["השימוש באתר הוא על אחריותו הבלעדית של המשתמש. Myostudio, בעליו ומי מטעמו לא יהיו אחראים בשום אופן לכל נזק, ישיר או עקיף, שעשוי להיגרם בקשר לשימוש באתר, לרבות תקלה, שינוי או אובדן של כרטיסים, פלייליסטים ונתונים באתר או בחשבון ה-Yoto. אין להם גם אחריות לאופן השימוש באתר, לרבות לתוכן שמשתמשים מוסיפים לכרטיסים, מעלים או משתפים.", "אתם אחראים לתוכן שאתם מוסיפים ומשתפים, ולחשבון ה-Yoto שלכם אצל Yoto Limited. אנחנו לא אחראים לתוכן של אתרים אחרים, לנזק שנגרם משימוש בשירות או מהפסקה שלו, או לאובדן כרטיסים ונתונים, ככל שהדין מתיר. כדאי לשמור עותק של קבצים חשובים."] },
  { h: "כרטיס אישי ותמיכה באתר", li: [
    ["כרטיס אישי (פיילוט)", "הכרטיס האישי ניתן בחינם, רק למשפחות שהזמנו (למשל כתודה על תרומה לקהילה). הבחירה את מי להזמין היא שלנו. נשתדל להכין כל בקשה תוך כמה ימים, אבל אין התחייבות לזמן, ואנחנו רשאים לא להכין בקשה. הסיפור נכתב בשבילכם לשימוש אישי ומשפחתי, ולא נכנס לספרייה."],
    ["תמיכה באתר", "התמיכה היא בהתנדבות מלאה, דרך אפליקציית Bit. היא לא נותנת הטבות, עדיפות או גישה מיוחדת, ואינה תרומה לעמותה (אין עליה קבלה לצורכי מס). העברתם בטעות? כתבו לנו."],
  ] },
  { h: "פרטיות", p: ["מה נאסף ולמה מוסבר במדיניות הפרטיות."] },
  { h: "שינויים, דין וקשר", p: ["ייתכן שנעדכן את התנאים. נעדכן את התאריך בראש העמוד, ושימוש בשירות אחרי עדכון הוא הסכמה לתנאים החדשים. על התנאים חלים דיני מדינת ישראל. שאלות: " + MAIL + "."] },
];

const EN: Sec[] = [
  { h: "The service", p: ["Myostudio is a free service for personal and family use, for making Yoto player cards from links and files and sharing cards with other families. The site is run privately by Yotam Ben-Shalom and is not meant for any commercial use. It's provided as is, with no promise that it always works or that every link succeeds.", "The site has no connection whatsoever with Yoto Limited or any other company, with their trademarks, or with any profit-making purpose, and it doesn't act on their behalf or with them. The name Yoto appears only to describe which player the site works with; it is a trademark of Yoto Limited."] },
  { h: "What you may upload and share", li: [
    ["Only content you may use", "public podcasts and stories, content you made yourself, or files you bought for personal use."],
    ["In the library, only content free to share", "public content that may be passed on, or your own. Don't share commercial music, paid audiobooks, YouTube content or personal recordings of children."],
    ["Suitable for children", "library content must suit children: no graphic violence, sexual content, hate or advertising."],
    ["A library card is public", "every library card has a page anyone can open, even without an account, and search engines may show it. Its name, description, cover and track names are visible there, without your name or email."],
  ] },
  { h: "Fair use", p: ["To keep the service free for everyone there are daily limits (for example how many cards and shares a day). Don't try to get around the limits, break in, overload the site or use it automatically."] },
  { h: "Reports and removal", p: [`You can report a library card; a card with several reports is hidden until checked. Whoever runs the site may remove content, limit or block a user who breaks these terms, and delete unused accounts. Rights holders who find their content in the library may write to ${MAIL}, and it will be removed.`, "The site's administrator can see every card created on the site, including cards that weren't shared in the library. If a request is received to remove a card because of a copyright infringement, the site reserves the right to remove the card from the library and from users' accounts as needed, including from their Yoto account."] },
  { h: "Responsibility", p: ["Use of the site is at the user's sole responsibility. Myostudio, its owner and anyone acting on their behalf will in no way be liable for any damage, direct or indirect, that may arise in connection with using the site, including a fault in, change to or loss of cards, playlists and data on the site or in your Yoto account. Nor are they responsible for how the site is used, including for content that users add to cards, upload or share.", "You're responsible for the content you add and share, and for your account with Yoto Limited. As far as the law allows, we're not responsible for other sites' content, for damage from using the service or from it stopping, or for lost cards and data. Keep a copy of important files."] },
  { h: "Personal cards and supporting the site", li: [
    ["Personal card (pilot)", "the personal card is free, and only for families we invite (for example as a thank-you for giving to the community). Who to invite is our choice. We try to make each request within a few days, but there's no promised time, and we may decline a request. The story is written for you, for personal and family use, and never goes to the library."],
    ["Supporting the site", "support is entirely voluntary, through the Bit app. It gives no benefits, priority or special access, and isn't a donation to a charity (no tax receipt). Sent by mistake? Write to us."],
  ] },
  { h: "Privacy", p: ["What we collect and why is explained in the privacy policy."] },
  { h: "Changes, law and contact", p: [`We may update these terms and will update the date at the top; using the service after an update means you accept the new terms. Israeli law applies. Questions: ${MAIL}.`] },
];

export default async function Terms() {
  const { lang } = await pageLang();
  return (<><Top />{lang === "en"
    ? <Legal lang="en" title="Terms of use" updated="Last updated: 23 December 2026" intro="The rules for using Myostudio, in short and plain words." secs={EN} />
    : <Legal lang="he" title="תנאי שימוש" updated="עודכן לאחרונה: 23 בדצמבר 2026" intro="הכללים לשימוש ב-Myostudio, בקצרה ובמילים פשוטות." secs={HE} />}</>);
}
