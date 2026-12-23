/** The kids' radio is still being tried out: only admins and people they invited (lib/radio-test) see it, until RADIO_LIVE=1 opens it to everyone. */
export const radioLive = () => process.env.RADIO_LIVE === "1";
