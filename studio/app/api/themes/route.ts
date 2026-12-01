import { THEME_LIST } from "@/lib/art";
export async function GET() {
  return Response.json({ themes: THEME_LIST }, { headers: { "Cache-Control": "public, max-age=3600" } });
}
