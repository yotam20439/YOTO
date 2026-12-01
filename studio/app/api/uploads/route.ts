import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { currentUser } from "@/lib/auth";

/** Issues short-lived tokens so the browser can upload audio straight to private storage (no 4.5MB request limit). */
export async function POST(req: Request) {
  const body = (await req.json()) as HandleUploadBody;
  try {
    const res = await handleUpload({
      body, request: req,
      onBeforeGenerateToken: async (pathname) => {
        const u = await currentUser();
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
