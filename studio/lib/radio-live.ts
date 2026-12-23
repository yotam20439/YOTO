import { isAdmin } from "@/lib/track";

/** The kids' radio is still being tried out: only admins see its page and player, until RADIO_LIVE=1 opens it to everyone. */
export const radioLive = () => process.env.RADIO_LIVE === "1";
export const radioOpen = (email?: string | null) => radioLive() || isAdmin(email);
