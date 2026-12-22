import { donateUrl } from "@/lib/support";
import { CookieSettingsLink } from "@/components/CookieConsent";

/** Links at the foot of every page. "Support the site" shows only once a payment link is set. */
export default async function Footer() {
  const support = !!(await donateUrl());
  return <footer className="sitefoot small"><a href="/privacy">מדיניות פרטיות</a> · <a href="/terms">תנאי שימוש</a> · <CookieSettingsLink /> · <a href="/account">החשבון שלי</a> · <a href="/creators">ליוצרי תוכן</a> · <a href="/about">מי אני</a>{support && <> · <a href="/support">☕ תמיכה באתר</a></>}</footer>;
}
