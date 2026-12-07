import { currentUser } from "@/lib/auth";
import { helperCmd } from "@/lib/helper-script";
import { originOf } from "@/lib/http";
import { track } from "@/lib/track";
import { siteUrl } from "@/lib/site";

export async function GET(req: Request) {
  const u = await currentUser();
  if (!u) return new Response("Please log in first", { status: 401 });
  if (!(await import("@/lib/track")).isOwner(u.email)) return new Response("Not available", { status: 410 });
  await track("helper_download", { userId: u.id });
  const server = siteUrl(originOf(req));
  return new Response(helperCmd(server, u.helper_key), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": 'attachment; filename="Yoto-Helper.cmd"',
      "Cache-Control": "no-store",
    },
  });
}
