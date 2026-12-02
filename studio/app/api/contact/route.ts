import { json } from "@/lib/http";

/** How people can reach the site's owner when something breaks. Set CONTACT_EMAIL / CONTACT_FACEBOOK in the project's env. */
export async function GET() {
  const email = process.env.CONTACT_EMAIL || (process.env.ADMIN_EMAILS || "").split(/[,\s]+/).filter(Boolean)[0] || "";
  const facebook = process.env.CONTACT_FACEBOOK || "";
  return json({ email, facebook: /^https:\/\/(www\.|m\.)?(facebook\.com|fb\.com|m\.me)\//.test(facebook) ? facebook : "" }, 200);
}
