import type { Metadata } from "next";
import Top from "@/components/Top";
import Ico from "@/components/Ico";
import CreatorsTool from "@/components/CreatorsTool";
import { pageLang } from "@/lib/lang";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "ליוצרי פודקאסטים ותוכן לילדים – Myostudio",
  description: "קישור אחד שהמאזינים שלכם לוחצים עליו, והתוכן שלכם נכנס לנגן ה-Yoto שלהם. בחינם, ופרקים חדשים מתעדכנים לבד.",
  openGraph: { title: "🎧 התוכן שלכם, בנגן ה-Yoto של המאזינים", description: "קישור אחד, והפודקאסט שלכם הוא כרטיס Yoto. בחינם.", images: [{ url: "/og.png", width: 1200, height: 630 }] },
};

/** For podcast and kids-content creators: one link that puts their content on their listeners' Yoto players. */
export default async function Creators() {
  const { lang } = await pageLang();
  const en = lang === "en";
  return (
    <>
      <Top />
      <div className="wrap" style={{ maxWidth: 720 }}>
        <div className="hero" style={{ paddingTop: 10 }}>
          <h1><Ico n="mic" size={40} />{en ? "Make podcasts or stories for kids?" : "יוצרים פודקאסט או תוכן לילדים?"}</h1>
          <p className="lead">{en ? "Give your listeners one link: they tap it, and your content becomes a card on their Yoto player. Free for you and for them, and new episodes update on the card by themselves." : "תנו למאזינים קישור אחד: הם לוחצים, והתוכן שלכם נהיה כרטיס בנגן ה-Yoto שלהם. בחינם, לכם ולהם, ופרקים חדשים מתעדכנים בכרטיס לבד."}</p>
        </div>
        <CreatorsTool en={en} />
        <div className="panel small">
          <h2 className="h3"><Ico n="bulb" />{en ? "How it works" : "איך זה עובד"}</h2>
          <ol style={{ margin: 0, paddingInlineStart: 20, lineHeight: 1.7 }}>
            <li>{en ? "Paste a public link to your podcast (Spotify, Apple Podcasts, RSS) or your page." : "מדביקים קישור ציבורי לפודקאסט (ספוטיפיי, אפל פודקאסטים, RSS) או לעמוד התוכן."}</li>
            <li>{en ? "Share the link, the ready post or the button with your audience." : "משתפים עם הקהל את הקישור, את הפוסט המוכן או את הכפתור."}</li>
            <li>{en ? "A listener who taps it signs up for free, connects Yoto, and the card is made. If it's already in our library, it's one tap." : "מי שלוחץ נרשם בחינם, מחבר את ה-Yoto, והכרטיס נוצר. אם התוכן כבר בספרייה שלנו, זו לחיצה אחת."}</li>
          </ol>
          <p className="muted" style={{ marginBottom: 0 }}>{en ? "The site isn't connected to Yoto Limited. The audio is taken from your public feed, as a podcast app does, into each listener's own Yoto account." : "האתר אינו קשור ל-Yoto Limited. השמע נלקח מהפיד הציבורי שלכם, כמו שעושה אפליקציית פודקאסטים, אל חשבון ה-Yoto של כל מאזין."}</p>
        </div>
      </div>
    </>
  );
}
