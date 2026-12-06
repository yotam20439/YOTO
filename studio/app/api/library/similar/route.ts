import { NextResponse } from "next/server";
import { requireUser, json } from "@/lib/http";
import { similarForLinks, similarForJob } from "@/lib/dedupe";
import { track } from "@/lib/track";

export const maxDuration = 20;

/** Cards already in the library that look like what this person is about to build. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  const matches = b.jobId ? await similarForJob(u.id, String(b.jobId)) : await similarForLinks(u.id, String(b.links || "").split(/\s+/).filter(Boolean));
  if (matches.length) await track("similar_shown", { userId: u.id, meta: { where: b.jobId ? "job" : "new", reason: matches[0].reason, ids: matches.map((m) => m.id) } });
  return json({ matches });
}
