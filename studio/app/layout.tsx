import "./globals.css";
import type { Metadata } from "next";
import Doodles from "@/components/Doodles";
import Beacon from "@/components/Beacon";

export const metadata: Metadata = { title: "Yoto Studio – כרטיסים לנגן בקלות", description: "יוצרים כרטיסי Yoto מפודקאסטים, שירים וסיפורים – עם אייקונים וכריכה" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;600;700;800;900&family=Secular+One&display=swap" />
      </head>
      <body><Doodles /><Beacon /><main className="content">{children}</main></body>
    </html>
  );
}
