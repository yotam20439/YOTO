import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
export async function studioAdmin() { const u = await currentUser().catch(() => null); return u && isAdmin(u.email) ? u : null; }
