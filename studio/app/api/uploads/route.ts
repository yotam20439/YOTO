import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { currentUser } from "@/lib/auth";
import { liveInvite } from "@/lib/invites";

/** Issues short-lived tokens so the browser can upload audio straight to private storage (no 4.5MB request limit). */
export async function POST(req: Request) {
  const body = (await req.json()) as HandleUploadBody;
  try {
    const res = await handleUpload({
      body, request: req,
      onBeforeGenerateToken: async (pathname) => {
        // a recording from a grandparent's link: no account, the link itself is the permission
        const inv = /^inv\/(v_[\w-]{10,40})\//.exec(pathname);
        if (inv) {
          if (!(await liveInvite(inv[1]))) throw new Error("הקישור הזה כבר לא פעיל");
          return { allowedContentTypes: ["audio/*", "video/mp4", "application/octet-stream"], maximumSizeInBytes: 100 * 1024 * 1024, addRandomSuffix: true, tokenPayload: JSON.stringify({ invite: inv[1] }) };
        }
        const u = await currentUser();
        // the studio: the admin uploads finished episodes and background sounds
        if (pathname.startsWith("studio/")) {
          const { isAdmin } = await import("@/lib/track");
          if (!u || !isAdmin(u.email)) throw new Error("אין הרשאה");
          return { allowedContentTypes: ["audio/*", "application/octet-stream"], maximumSizeInBytes: 100 * 1024 * 1024, addRandomSuffix: true, tokenPayload: JSON.stringify({ studio: u.id }) };
        }
        if (!u) throw new Error("צריך להתחבר");
        if (!pathname.startsWith(`u/${u.id}/`)) throw new Error("נתיב לא מורשה");
        return {
          allowedContentTypes: ["audio/*", "video/mp4", "application/octet-stream"],
          maximumSizeInBytes: 100 * 1024 * 1024,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ userId: u.id }),
        };
      },
      onUploadCompleted: async () => {},
    });
    return Response.json(res);
  } catch (e: any) {
    return Response.json({ error: e?.message || "upload failed" }, { status: 400 });
  }
}
