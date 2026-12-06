/**
 * The test site (Vercel preview of the "staging" branch). It has its own database: the Neon branch "staging",
 * a copy of the live one (DATABASE_URL set for the staging git branch only). The copy still holds real users'
 * push subscriptions and emails, so it must not do things they would notice: no pushes, no announcements or
 * one-time tasks, no background rounds. Building cards works as usual.
 */
export const IS_STAGING = process.env.VERCEL_ENV === "preview";
