import "./globals.css";
import type { Metadata } from "next";
import StagingBar from "@/components/StagingBar";
import Doodles from "@/components/Doodles";
import Beacon from "@/components/Beacon";
import { SW } from "@/components/AppBits";
import { cookies, headers } from "next/headers";
import Translate from "@/components/Translate";
import LangSwitch from "@/components/LangSwitch";
import { pageLang } from "@/lib/lang";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "Yoto Studio – כרטיסים לנגן בקלות", description: "יוצרים כרטיסי Yoto מפודקאסטים, שירים וסיפורים – עם אייקונים וכריכה",
  manifest: "/manifest.webmanifest", appleWebApp: { capable: true, title: "Yoto Studio", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/apple-touch-icon.png" },
};
export const viewport = { themeColor: "#ff5c8a" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { lang, user, saved, cookie } = await pageLang();
  return (
    <html lang={lang} dir={lang === "en" ? "ltr" : "rtl"}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;600;700;800;900&family=Secular+One&display=swap" />
      </head>
      <body><StagingBar /><Doodles /><Beacon /><SW />{lang === "en" && <Translate />}<LangSwitch lang={lang} sync={user ? (saved ? (saved !== cookie ? "cookie" : null) : (cookie === "en" || cookie === "he" ? "account" : null)) : null} /><main className="content">{children}<Footer /></main></body>
    </html>
  );
}
