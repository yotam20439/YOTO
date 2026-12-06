/**
 * The test site (Vercel preview of the "staging" branch) shares the live database, so it must not do things
 * real users would notice: no pushes, no announcements or one-time tasks, no background rounds. Building cards works as usual.
 */
export const IS_STAGING = process.env.VERCEL_ENV === "preview";
