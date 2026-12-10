import type { Metadata } from "next";
import Top from "@/components/Top";
import Guide from "@/components/Guide";

export const metadata: Metadata = {
  title: "How to make a Yoto card from a podcast (MYO) – Yoto Studio",
  description: "A short guide: paste a link to a podcast from Spotify, Apple Podcasts or RSS, and it becomes a Make Your Own card on your Yoto player. Free.",
  alternates: { canonical: "/en/guide/podcast-to-yoto", languages: { en: "/en/guide/podcast-to-yoto", he: "/guide/podcast-to-yoto" } },
  openGraph: { locale: "en_US", title: "How to make a Yoto card from a podcast", description: "Paste a link, and the podcast is a card on your Yoto. Free.", images: [{ url: "/og-en.png", width: 1200, height: 630, alt: "Yoto Studio: podcasts, songs and stories as Yoto cards" }] },
  twitter: { card: "summary_large_image", images: ["/og-en.png"] },
};
export default function Page() { return <><Top /><Guide en /></>; }
