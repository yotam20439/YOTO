import "./globals.css";
import type { Metadata } from "next";
import StagingBar from "@/components/StagingBar";
import Doodles from "@/components/Doodles";
import Beacon from "@/components/Beacon";
import CookieConsent from "@/components/CookieConsent";
import NavLoader from "@/components/NavLoader";
import { SW } from "@/components/AppBits";
import { cookies, headers } from "next/headers";
import Translate from "@/components/Translate";
import LangSwitch from "@/components/LangSwitch";
import { pageLang } from "@/lib/lang";
import RadioPlayer from "@/components/RadioPlayer";
import RadioInvite from "@/components/RadioInvite";
import { radioAccess } from "@/lib/radio-test";
import A11y from "@/components/A11y";
import A11yBar from "@/components/A11yBar";
import Footer from "@/components/Footer";
import Dialogs from "@/components/Dialog";
import { MoveStrip } from "@/components/MoveNotice";

export const metadata: Metadata = {
  title: "Myostudio – כרטיסים לנגן בקלות", description: "יוצרים כרטיסי Yoto מפודקאסטים, שירים וסיפורים – עם אייקונים וכריכה",
  manifest: "/manifest.webmanifest", appleWebApp: { capable: true, title: "Myostudio", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/apple-touch-icon.png" },
  // the picture and text when the site's link is shared (WhatsApp, Facebook…); card pages set their own
  metadataBase: new URL(process.env.SITE_URL || "https://stud-yo.vercel.app"),
  openGraph: { title: "Myostudio – פודקאסטים, שירים וסיפורים לכרטיסי Yoto", description: "מדביקים קישור, והכרטיס בנגן. עם אייקונים וכריכה, ופרקים חדשים מתעדכנים לבד. בחינם.", siteName: "Myostudio", locale: "he_IL", type: "website", images: [{ url: "/og.png", width: 1200, height: 630, alt: "Myostudio" }] },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
};
// "only light": the site has one light look, and phones in dark mode must not repaint it dark by themselves
export const viewport = { themeColor: "#ff5c8a", colorScheme: "only light" as const };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { lang, user, saved, cookie } = await pageLang();
  const radio = await radioAccess(user);
  return (
    <html lang={lang} dir={lang === "en" ? "ltr" : "rtl"}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;600;700;800;900&family=Secular+One&display=swap" />
      </head>
      <body><A11y /><A11yBar /><StagingBar /><MoveStrip /><Doodles /><Beacon /><CookieConsent /><SW /><NavLoader />{radio.access === "invited" ? <RadioInvite text={radio.text || ""} /> : radio.access && <RadioPlayer tester={radio.access === "tester"} />}<Dialogs />{lang === "en" && <Translate />}<LangSwitch lang={lang} sync={user ? (saved ? (saved !== cookie ? "cookie" : null) : (cookie === "en" || cookie === "he" ? "account" : null)) : null} /><main className="content" id="content">{children}<Footer /></main></body>
    </html>
  );
}
