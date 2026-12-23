import { Px } from "./Doodles";
import Ico from "./Ico";

/** The site's new address (Railway). Users are told about it on the current Vercel site before the move. */
export const NEW_ADDRESS = "https://myostudio.net";
const SHOWN = NEW_ADDRESS.replace(/^https:\/\//, "");

/** The move notices belong to the current (Vercel) site only, not to the new one. */
export const moveNoticeOn = () => !process.env.RAILWAY_ENVIRONMENT;

/** A colourful strip at the top of every page that stays put and can't be closed. */
export function MoveStrip() {
  if (!moveNoticeOn()) return null;
  return (
    <aside className="movestrip" aria-label="כתובת חדשה">
      <a href={NEW_ADDRESS}>
        <Ico n="sparkle" />
        <b>בקרוב עוברים לכתובת חדשה:</b>
        <span className="addr" dir="ltr" translate="no">{SHOWN}</span>
      </a>
    </aside>
  );
}

/** A card on the home page about the new address, with a link to it. */
export function MoveCard() {
  if (!moveNoticeOn()) return null;
  return (
    <div className="panel movecard">
      <div className="movepx"><Px name="bus" size={46} /><Px name="house" size={46} /></div>
      <div className="movebody">
        <h2>בקרוב עוברים לכתובת חדשה</h2>
        <p>האתר עובר לבית חדש: <b dir="ltr" translate="no">{SHOWN}</b>. עד המעבר ממשיכים כאן כרגיל, והכרטיסים שלכם עוברים איתנו.</p>
      </div>
      <a className="btn primary" href={NEW_ADDRESS}>לכתובת החדשה ←</a>
    </div>
  );
}
