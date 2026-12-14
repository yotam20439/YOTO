"use client";
import { useEffect, useState } from "react";
import Loader from "./Loader";
import Ico from "./Ico";
import PodcastCoverOffer from "./PodcastCoverOffer";

/** The person's podcast cards that can take the new podcast-picture cover, each with its own button. */
export default function PodcastCoversList() {
  const [cards, setCards] = useState<{ id: string; title: string }[] | null>(null);
  useEffect(() => { fetch("/api/podcast-covers").then((r) => r.json()).then((d) => setCards(d.cards || [])).catch(() => setCards([])); }, []);
  return (
    <div className="wrap">
      <a href="/home" className="small">→ חזרה לכרטיסים שלי</a>
      <h1 className="ttl"><Ico n="palette" />כריכה חדשה לכרטיסי פודקאסט</h1>
      <p className="muted">כרטיסים מפודקאסט שיש לו תמונה משלו יכולים לקבל כריכה עם התמונה של הפודקאסט. זה לגמרי לבחירתכם: כרטיס שלא תחליפו נשאר בדיוק כמו שהוא. בהחלפה רק הכריכה משתנה, והרצועות, האייקונים והשם נשארים כמו שהם.</p>
      {cards === null ? <Loader /> : !cards.length ? <div className="okbox">אין כרגע כרטיסי פודקאסט שאפשר להחליף להם כריכה.</div>
        : cards.map((c) => <PodcastCoverOffer key={c.id} cardId={c.id} title={c.title} />)}
    </div>
  );
}
