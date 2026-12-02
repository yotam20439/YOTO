import Top from "@/components/Top";
import Legal, { Sec } from "@/components/Legal";
import { pageLang } from "@/lib/lang";

export const metadata = { title: "מדיניות פרטיות – Yoto Studio" };
const MAIL = process.env.CONTACT_EMAIL || "benshalomyotam@gmail.com";

const HE: Sec[] = [
  { h: "מי אנחנו", p: [`Yoto Studio הוא אתר פרטי, חינמי ועצמאי שמפעיל יותם (מפעיל האתר), שעוזר להורים ליצור כרטיסים לנגן Yoto מקישורים וקבצים. האתר אינו קשור לחברת Yoto ואינו מטעמה. לכל שאלה בנושא פרטיות: ${MAIL}.`] },
  { h: "איזה מידע נאסף, ולמה", li: [
    ["פרטי החשבון", "שם, כתובת מייל וסיסמה. הסיסמה לא נשמרת כמות שהיא, אלא כגיבוב מוצפן (scrypt) שאי אפשר לשחזר ממנו את הסיסמה. משמשים לכניסה, לזיהוי ולתמיכה."],
    ["העדפות", "שפת הממשק, וטווח גילים מועדף לתוכן (למשל 3-6), אם בחרתם. בחירת הטווח אינה חובה, ואיננו אוספים את גיל הילד. הטווח משמש רק כדי להציג קודם כרטיסים שמתאימים לו."],
    ["החיבור לחשבון ה-Yoto", "כשאתם מחברים את חשבון ה-Yoto, Yoto מנפיקה לנו אסימוני גישה ומזהה של החשבון. אנחנו לא מקבלים ולא רואים את סיסמת ה-Yoto. האסימונים נשמרים מוצפנים (AES-256), ומפתח ההצפנה שמור בנפרד ממסד הנתונים. האסימונים משמשים ליצירת כרטיסים בחשבון שלכם, להעלאת שמע, אייקונים וכריכות, לקריאת כרטיסים שלכם לצורך עריכה או שיתוף בספרייה, ולשחזור סיסמה דרך Yoto."],
    ["תוכן שאתם מוסיפים", "קישורים שהדבקתם, קבצי שמע והקלטות שהעליתם, ושמות הכרטיסים, הרצועות, האייקונים והרקעים שבחרתם. קבצים שהעליתם נשמרים זמנית ונמחקים אחרי שהם עולים ל-Yoto, או כשמבטלים. הקישורים נשמרים כדי לבנות את הכרטיס ולעדכן אותו (למשל כשביקשתם מעקב אחרי פרקים חדשים)."],
    ["הספרייה", "כשאתם משתפים כרטיס בספרייה נשמרים שמו, תיאורו, הכריכה, רשימת הרצועות וקישורי המקור, ועותק של קבצי השמע שלו (עד מגבלת נפח), כדי שמשתמשים אחרים יוכלו להוסיף אותו לנגן שלהם. הכרטיס מוצג בלי השם והמייל שלכם. נשמרים גם הלבבות שסימנתם, בקשות והצבעות ללוח הבקשות, ודיווחים על כרטיסים."],
    ["התראות", "אם הפעלתם התראות: כתובת המנוי שהדפדפן נותן, מפתחות ההצפנה שלו וסוג הדפדפן. משמשים רק לשליחת התראות על הכרטיסים שלכם (למשל כשכרטיס מוכן או מחכה לאישור). אפשר לבטל בכל רגע בהגדרות הדפדפן."],
    ["נתוני שימוש", "העמודים שבהם ביקרתם, מאיזה אתר או קישור הגעתם, אם הגעתם מטלפון, הפעולות שעשיתם באתר (למשל יצירת כרטיס או הוספה מהספרייה) ומזהה דפדפן אקראי. בזמן שהאתר פתוח נשמרים גם העמוד הנוכחי ומתי נראיתם לאחרונה. משמשים לסטטיסטיקה, לאיתור תקלות ולשיפור האתר."],
    ["אבטחה", "ניסיונות כניסה עם סיסמה שגויה (המייל והזמן), כדי לחסום ניחוש סיסמאות."],
    ["פניות", "כשאתם כותבים לנו, נשמר מה שכתבתם, כולל פרטי התקלה שההודעה ממלאת לבד (מזהה הניסיון והקישורים)."],
  ], p: ["אנחנו לא אוספים אמצעי תשלום, מיקום או אנשי קשר. אנחנו לא שומרים את כתובת ה-IP שלכם, אבל ספקית האירוח שומרת אותה ביומני השרת לזמן קצר. אנחנו לא מוכרים מידע, לא משתמשים בו לפרסום ולא מעבירים אותו למפרסמים."] },
  { h: "עוגיות ואחסון בדפדפן", li: [
    ["ys_session", "שומרת אתכם מחוברים."], ["ys_vid", "מזהה אקראי של הדפדפן, לסטטיסטיקה."], ["ys_lang", "השפה שבחרתם."],
    ["ys_oauth, ys_reset", "זמניות, ל-15 דקות, בזמן חיבור ל-Yoto ושחזור סיסמה."],
    ["אחסון מקומי", "אם הסתרתם את הצעת ההתקנה של האפליקציה, ואילו הודעות כבר ראיתם."],
  ], p: ["אין באתר עוגיות של פרסום או של מעקב מצד שלישי."] },
  { h: "עם מי המידע משותף", p: ["אנחנו נעזרים בספקים שמעבדים מידע בשבילנו, רק כמה שצריך כדי שהשירות יעבוד. חלקם מאחסנים מידע מחוץ לישראל, בין השאר בארה\"ב."], li: [
    ["Vercel", "אירוח האתר ואחסון קבצים (שמע, כריכות ועותקי הספרייה)."], ["Neon", "מסד הנתונים."],
    ["Yoto", "מה שנחוץ כדי ליצור ולערוך כרטיסים בחשבון שלכם. המידע אצל Yoto כפוף למדיניות הפרטיות של Yoto."],
    ["שירותי ההתראות של הדפדפן", "Google, Apple או Mozilla, לפי הדפדפן, מעבירים את ההתראות. תוכן ההתראה מוצפן."],
    ["Google Fonts", "הדפדפן טוען את הגופנים של האתר משרתי Google, ולכן Google רואה את כתובת ה-IP שלכם."],
    ["אתרי התוכן", "השרת שלנו, ולא הדפדפן שלכם, פונה לאתרים שמהם אתם מבקשים תוכן, ולספריית הפודקאסטים של Apple לחיפוש לפי שם פודקאסט או פרק, בלי פרטים שלכם."],
  ] },
  { h: "מי רואה מה", p: ["מפעיל האתר רואה בעמוד הסטטיסטיקות שמות, מיילים, פעילות, קישורים שנכשלו ומי מחובר כרגע, לצורך תפעול ותמיכה בלבד.", "משתמשים אחרים רואים רק כרטיסי ספרייה ששיתפתם, בלי השם והמייל שלכם, וכמה לבבות והוספות קיבלו. מי שקיבל מכם קישור לכרטיס יכול לראות את הכרטיס.", "נמסור מידע לרשויות רק אם נהיה מחויבים לכך לפי דין."] },
  { h: "כמה זמן המידע נשמר", li: [
    ["החשבון והתוכן שלו", "כל עוד החשבון קיים."], ["קבצים שהעליתם", "עד שהם עולים ל-Yoto, או עד שמבטלים."],
    ["ניסיונות כניסה שגויים", "30 יום."], ["מי באתר עכשיו", "7 ימים."], ["נתוני שימוש", "עד 24 חודשים."],
  ], p: ["מחיקת החשבון מוחקת את המשתמש, הכרטיסים שיצרתם באתר, הכרטיסים ששיתפתם בספרייה והעותקים שלהם, הלבבות, הבקשות, ההתראות ונתוני השימוש שלכם, ואת החיבור ל-Yoto. הכרטיסים עצמם נשארים בחשבון ה-Yoto שלכם, וכרטיסים שאחרים כבר הוסיפו מהספרייה נשארים אצלם. גיבויים של הספקים עשויים להחזיק עותק לתקופה קצרה נוספת."] },
  { h: "הזכויות שלכם", p: ["אתם יכולים לעיין במידע עליכם, לתקן אותו ולמחוק אותו. את השם והסיסמה אפשר לשנות בעמוד \"החשבון שלי\", ושם אפשר גם למחוק את החשבון. לקבלת עותק של המידע, או לכל בקשה אחרת, כתבו ל-" + MAIL + ". אפשר לנתק את החיבור ל-Yoto בכל רגע, גם מתוך ההגדרות של Yoto."] },
  { h: "ילדים", p: ["השירות מיועד להורים ולמבוגרים. איננו אוספים ביודעין מידע מילדים, וגם לא את גיל הילד: אפשר לבחור, אם רוצים, טווח גילים מועדף לתוכן. אם אתם מקליטים, הימנעו מפרטים מזהים של ילדים, ואל תשתפו בספרייה הקלטות אישיות."] },
  { h: "אבטחה", p: ["החיבור לאתר מוצפן (HTTPS), הסיסמאות נשמרות כגיבוב, אסימוני הגישה ל-Yoto נשמרים מוצפנים, הקבצים נשמרים באחסון פרטי והגישה למידע מוגבלת. אין אבטחה מושלמת, ואם נגלה פגיעה במידע שלכם נודיע לכם כפי שהדין דורש."] },
  { h: "שינויים ויצירת קשר", p: [`אם נשנה את המדיניות נעדכן את התאריך בראש העמוד, ועל שינוי מהותי נודיע באתר. שאלות, בקשות ותלונות: ${MAIL}.`] },
];

const EN: Sec[] = [
  { h: "Who we are", p: [`Yoto Studio is a private, free and independent website run by Yotam (the site operator) that helps parents make cards for the Yoto player from links and files. It is not affiliated with or endorsed by Yoto. Privacy questions: ${MAIL}.`] },
  { h: "What we collect, and why", li: [
    ["Account details", "Name, email address and password. The password isn't stored as such, only as an encrypted hash (scrypt) that can't be turned back into the password. Used to sign you in, identify you and support you."],
    ["Preferences", "The interface language, and a preferred age range for content (such as 3-6) if you chose one. Choosing a range is optional, and we don't collect a child's age. The range is used only to show matching cards first."],
    ["Your Yoto connection", "When you connect your Yoto account, Yoto issues us access tokens and an id of the account. We never receive or see your Yoto password. The tokens are stored encrypted (AES-256), with the key kept apart from the database. The tokens are used to create cards in your account, upload audio, icons and covers, read your cards to edit them or share them in the library, and recover your password through Yoto."],
    ["Content you add", "Links you paste, audio files and recordings you upload, and the names, icons and backgrounds you choose. Uploaded files are kept temporarily and deleted once they're in Yoto, or when you cancel. Links are kept to build the card and update it (for example when you follow new episodes)."],
    ["The library", "When you share a card in the library we keep its name, description, cover, track list and source links, and a copy of its audio (within a storage limit), so others can add it to their player. The card is shown without your name or email. We also keep the hearts you give, requests and votes on the request board, and reports about cards."],
    ["Notifications", "If you turn them on: the subscription address your browser gives, its encryption keys and the browser type. Used only to notify you about your cards (for example when a card is ready or waiting for you). You can turn them off at any time in your browser settings."],
    ["Usage data", "Pages you visit, which site or link you came from, whether you're on a phone, what you do on the site (for example making a card or adding one from the library) and a random browser id. While the site is open we also keep the current page and when you were last seen. Used for statistics, finding problems and improving the site."],
    ["Security", "Sign-in attempts with a wrong password (the email and time), to stop password guessing."],
    ["Messages", "When you write to us we keep what you wrote, including the problem details the message fills in (the attempt's id and links)."],
  ], p: ["We don't collect payment details, location or contacts. We don't store your IP address, though our hosting provider keeps it in server logs for a short time. We don't sell data, use it for advertising or pass it to advertisers."] },
  { h: "Cookies and browser storage", li: [
    ["ys_session", "keeps you signed in."], ["ys_vid", "a random id of the browser, for statistics."], ["ys_lang", "the language you chose."],
    ["ys_oauth, ys_reset", "temporary, 15 minutes, while connecting Yoto or resetting a password."],
    ["Local storage", "whether you hid the install suggestion, and which notes you've already seen."],
  ], p: ["There are no advertising or third-party tracking cookies."] },
  { h: "Who we share data with", p: ["We use providers that process data for us, only as needed to run the service. Some store data outside Israel, including in the United States."], li: [
    ["Vercel", "hosting and file storage (audio, covers and library copies)."], ["Neon", "the database."],
    ["Yoto", "what's needed to create and edit cards in your account; data at Yoto is subject to Yoto's privacy policy."],
    ["Browser push services", "Google, Apple or Mozilla, depending on your browser, deliver notifications; their content is encrypted."],
    ["Google Fonts", "your browser loads the site's fonts from Google's servers, so Google sees your IP address."],
    ["Content sites", "our server, not your browser, contacts the sites you ask for content from, and Apple's podcast directory to search by podcast or episode name, without your details."],
  ] },
  { h: "Who sees what", p: ["The site operator sees, on the statistics page, names, emails, activity, failed links and who is online, for running the site and support only.", "Other users see only library cards you shared, without your name or email, and how many hearts and adds they have. Anyone you send a card link to can see that card.", "We'll disclose data to authorities only when the law requires it."] },
  { h: "How long data is kept", li: [
    ["Your account and its content", "as long as the account exists."], ["Files you upload", "until they're in Yoto, or until you cancel."],
    ["Wrong sign-in attempts", "30 days."], ["Who's online now", "7 days."], ["Usage data", "up to 24 months."],
  ], p: ["Deleting your account deletes your user, the cards you made on the site, the cards you shared in the library and their copies, your hearts, requests, notifications and usage data, and the Yoto connection. The cards themselves stay in your Yoto account, and cards others already added from the library stay theirs. Providers' backups may keep a copy for a short while longer."] },
  { h: "Your rights", p: [`You may see, correct and delete your data. You can change your name and password on "My account", and delete the account there. For a copy of your data, or any other request, write to ${MAIL}. You can disconnect Yoto at any time, also from Yoto's own settings.`] },
  { h: "Children", p: ["The service is meant for parents and adults. We don't knowingly collect data from children, nor a child's age: you may choose, if you like, a preferred age range for content. When recording, avoid details that identify children, and don't share personal recordings in the library."] },
  { h: "Security", p: ["The connection is encrypted (HTTPS), passwords are stored hashed, Yoto access tokens are stored encrypted, files are kept in private storage and access to data is limited. No security is perfect; if we learn of a breach affecting your data we'll tell you as the law requires."] },
  { h: "Changes and contact", p: [`If we change this policy we'll update the date at the top, and announce material changes on the site. Questions, requests and complaints: ${MAIL}.`] },
];

export default async function Privacy() {
  const { lang } = await pageLang();
  return (<><Top />{lang === "en"
    ? <Legal lang="en" title="Privacy policy" updated="Last updated: 2 December 2026" intro="This page explains what Yoto Studio collects about you, what it's used for, who else gets it and how long it's kept." secs={EN} />
    : <Legal lang="he" title="מדיניות פרטיות" updated="עודכן לאחרונה: 2 בדצמבר 2026" intro="בעמוד הזה מוסבר איזה מידע Yoto Studio אוסף עליכם, למה הוא משמש, מי עוד מקבל אותו וכמה זמן הוא נשמר." secs={HE} />}</>);
}
