/**
 * The test site (Vercel preview of the "staging" branch). It has its own database: the Neon branch "staging",
 * a copy of the live one (DATABASE_URL set for the staging git branch only). The copy still holds real users'
 * push subscriptions and emails, so it must not do things they would notice: no pushes, no announcements or
 * one-time tasks, no background rounds. Building cards works as usual.
 */
export const ON_RAILWAY = !!process.env.RAILWAY_ENVIRONMENT;
/**
 * On Railway the site is quiet like the test site until it becomes the live one (SITE_LIVE=1 on the service): it
 * shares the live database, so before the switch it must not send pushes or emails or run the background rounds.
 */
export const RAILWAY_LIVE = ON_RAILWAY && process.env.SITE_LIVE === "1";
/** The Vercel copy after the move (MOVED_TO set there): it only sends visitors on, and stays quiet like the test site. */
export const MOVED_AWAY = !ON_RAILWAY && !!process.env.MOVED_TO;
export const IS_STAGING = process.env.VERCEL_ENV === "preview" || (ON_RAILWAY && !RAILWAY_LIVE) || MOVED_AWAY;
/** Where background work runs on a schedule by itself: Vercel's cron on the live Vercel site, our own timer on live Railway. */
export const HAS_SCHEDULER = (process.env.VERCEL_ENV === "production" && !MOVED_AWAY) || RAILWAY_LIVE;
