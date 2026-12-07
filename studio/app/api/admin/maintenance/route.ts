import { currentUser } from "@/lib/auth";
import { isOwner } from "@/lib/track";
import { json, fail } from "@/lib/http";
import { maintenanceOn, setMaintenance } from "@/lib/maintenance";

/** Owner only: maintenance mode on or off. */
export async function GET() {
  const u = await currentUser();
  if (!u || !isOwner(u.email)) return fail("not allowed", 403);
  return json({ on: await maintenanceOn() });
}

export async function POST(req: Request) {
  const u = await currentUser();
  if (!u || !isOwner(u.email)) return fail("not allowed", 403);
  const { on } = await req.json().catch(() => ({}));
  await setMaintenance(!!on);
  return json({ on: !!on });
}
