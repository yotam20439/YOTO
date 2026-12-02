import "./globals.css";
import type { Metadata } from "next";
import Doodles from "@/components/Doodles";
import Beacon from "@/components/Beacon";
import { SW } from "@/components/AppBits";

export const metadata: Metadata = {
  title: "Yoto Studio – כרטיסים לנגן בקלות", description: "יוצרים כרטיסי Yoto מפודקאסטים, שירים וסיפורים – עם אייקונים וכריכה",
  manifest: "/manifest.webmanifest", appleWebApp: { capable: true, title: "Yoto Studio", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/apple-touch-icon.png" },
};
export const viewport = { themeColor: "#ff5c8a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;600;700;800;900&family=Secular+One&display=swap" />
      </head>
      <body><Doodles /><Beacon /><SW /><main className="content">{children}</main></body>
    </html>
  );
}
