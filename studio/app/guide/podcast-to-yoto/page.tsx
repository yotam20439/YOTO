import type { Metadata } from "next";
import Top from "@/components/Top";
import Guide from "@/components/Guide";

export const metadata: Metadata = {
  title: "איך הופכים פודקאסט לכרטיס Yoto (MYO) – Yoto Studio",
  description: "מדריך קצר: מדביקים קישור לפודקאסט מספוטיפיי, אפל פודקאסטים או RSS, והוא נהיה כרטיס Make Your Own בנגן ה-Yoto. בחינם.",
  alternates: { canonical: "/guide/podcast-to-yoto", languages: { en: "/en/guide/podcast-to-yoto", he: "/guide/podcast-to-yoto" } },
};
export default function Page() { return <><Top /><Guide en={false} /></>; }
