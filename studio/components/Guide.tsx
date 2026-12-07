import Ico from "./Ico";

/** "How to make a Yoto card from a podcast": a plain how-to page, in Hebrew or English. */
export default function Guide({ en }: { en: boolean }) {
  const T = (he: string, e: string) => (en ? e : he);
  const steps = en ? [
    ["Copy the podcast's link", "From Spotify, Apple Podcasts or the podcast's RSS feed. A single episode works too."],
    ["Paste it in Yoto Studio", "Sign up free, connect your Yoto account once, and paste the link under \"New card\". Several links make one card."],
    ["Pick the episodes", "Choose which episodes go on the card and in what order. Every track gets a pixel icon by itself, and you can change it from hundreds of icons."],
    ["Get the card on the player", "The card is made in your Yoto account with a cover, and you link it to a blank Make Your Own card. Follow the podcast and new episodes are added by themselves."],
  ] : [
    ["מעתיקים את הקישור לפודקאסט", "מספוטיפיי, מאפל פודקאסטים או מפיד ה-RSS של הפודקאסט. גם פרק בודד עובד."],
    ["מדביקים ב-Yoto Studio", "נרשמים בחינם, מחברים פעם אחת את חשבון ה-Yoto, ומדביקים את הקישור ב\"כרטיס חדש\". כמה קישורים יוצרים כרטיס אחד."],
    ["בוחרים פרקים", "מחליטים אילו פרקים נכנסים לכרטיס ובאיזה סדר. כל רצועה מקבלת לבד אייקון פיקסלים, ואפשר להחליף אותו מתוך מאות אייקונים."],
    ["הכרטיס בנגן", "הכרטיס נוצר בחשבון ה-Yoto שלכם עם כריכה, ומקשרים אותו לכרטיס MYO ריק. עוקבים אחרי הפודקאסט, ופרקים חדשים נוספים לבד."],
  ];
  return (
    <div className="wrap guide" style={{ maxWidth: 720 }} dir={en ? "ltr" : "rtl"}>
      <div className="hero"><h1><Ico n="headphones" size={40} />{T("איך הופכים פודקאסט לכרטיס Yoto", "How to make a Yoto card from a podcast")}</h1>
        <p className="lead">{T("בלי להוריד קבצים ובלי תוכנות: מדביקים קישור, והפודקאסט נהיה כרטיס Make Your Own בנגן. בחינם.", "No downloading files and no software: paste a link, and the podcast becomes a Make Your Own card on the player. Free.")}</p></div>
      <div className="panel">
        <ol style={{ paddingInlineStart: 22, margin: 0 }}>
          {steps.map(([h, p], i) => <li key={i}><b>{h}.</b> {p}</li>)}
        </ol>
        <p style={{ textAlign: "center", marginBottom: 0 }}><a className="btn primary big" href="/">{T("להתחיל עכשיו, בחינם", "Start now, free")}</a></p>
      </div>
      <div className="panel">
        <h2 style={{ marginTop: 0 }}>{T("שאלות נפוצות", "Common questions")}</h2>
        <p><b>{T("כמה זה עולה?", "What does it cost?")}</b> {T("כלום. האתר חינמי.", "Nothing. The site is free.")}</p>
        <p><b>{T("צריך כרטיס מיוחד?", "Do I need a special card?")}</b> {T("כרטיס Make Your Own (MYO) ריק של Yoto. את הכרטיס שיצרנו מקשרים אליו באפליקציה של Yoto.", "A blank Yoto Make Your Own (MYO) card. You link the card we made to it in the Yoto app.")}</p>
        <p><b>{T("כמה פרקים נכנסים בכרטיס?", "How many episodes fit on a card?")}</b> {T("עד 100 רצועות בכרטיס. פודקאסט ארוך יותר? מפצלים לכמה כרטיסים.", "Up to 100 tracks per card. A longer podcast? Split it over a few cards.")}</p>
        <p><b>{T("כבר יש לי כרטיסים באפליקציה של Yoto", "I already have cards in the Yoto app")}</b> {T("בלחיצה על \"סנכרון מ-Yoto\" הם נכנסים לאתר, ושם משנים שמות, אייקונים וסדר.", "Press \"Sync from Yoto\" and they come into the site, where you change names, icons and order.")}</p>
        <p style={{ marginBottom: 0 }}><b>{T("לא רוצים ליצור בעצמכם?", "Rather not make one yourself?")}</b> <a href="/explore">{T("בספרייה יש כרטיסים מוכנים", "The library has ready cards")}</a>{T(", מוסיפים בלחיצה.", ", added in one tap.")}</p>
      </div>
      <p className="muted small" style={{ textAlign: "center" }}>{T("Yoto Studio אינו קשור ל-Yoto Limited.", "Yoto Studio isn't connected to Yoto Limited.")}</p>
    </div>
  );
}
