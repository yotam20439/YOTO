import "./globals.css";
import type { Metadata } from "next";
import Doodles from "@/components/Doodles";
import Beacon from "@/components/Beacon";
import { SW } from "@/components/AppBits";
import { cookies, headers } from "next/headers";
import Translate from "@/components/Translate";
import LangSwitch from "@/components/LangSwitch";
import { currentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Yoto Studio – כרטיסים לנגן בקלות", description: "יוצרים כרטיסי Yoto מפודקאסטים, שירים וסיפורים – עם אייקונים וכריכה",
  manifest: "/manifest.webmanifest", appleWebApp: { capable: true, title: "Yoto Studio", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/apple-touch-icon.png" },
};
export const viewport = { themeColor: "#ff5c8a" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // the language chosen in the account (any device), then in this browser; otherwise the device's language:
  // Hebrew for a Hebrew system, English for any other
  const cookie = (await cookies()).get("ys_lang")?.value;
  const user = await currentUser().catch(() => null);
  const saved = user?.lang === "en" || user?.lang === "he" ? user.lang : null;
  const chosen = saved || cookie;
  const h = await headers();
  const accept = (h.get("accept-language") || "he").toLowerCase();
  const bot = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|telegram|preview|vercel/i.test(h.get("user-agent") || "");
  const lang = chosen === "en" || chosen === "he" ? chosen : bot || /^(he|iw)\b/.test(accept) || !accept ? "he" : "en";
  return (
    <html lang={lang} dir={lang === "en" ? "ltr" : "rtl"}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;600;700;800;900&family=Secular+One&display=swap" />
      </head>
      <body><Doodles /><Beacon /><SW />{lang === "en" && <Translate />}<LangSwitch lang={lang} sync={user ? (saved ? (saved !== cookie ? "cookie" : null) : (cookie === "en" || cookie === "he" ? "account" : null)) : null} /><main className="content">{children}</main></body>
    </html>
  );
}
