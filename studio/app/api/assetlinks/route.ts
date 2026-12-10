import { one } from "@/lib/db";

/**
 * /.well-known/assetlinks.json (through proxy.ts): tells Android that the Yoto Studio app may show this site full
 * screen, without the address bar. It lists the SHA-256 fingerprints of the app's signing certificates: the upload key's,
 * and Google Play's app signing key's once the app is in Play. They're kept in settings 'android_sha256' (comma-separated),
 * so a new one can be added without a new version of the site. These fingerprints are public by design.
 */
const PACKAGE = "app.studyo.twa";

export async function GET() {
  const v = String((await one("select v from settings where k='android_sha256'").catch(() => null))?.v || "");
  const prints = v.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter((x) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(x));
  const body = prints.length ? [{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: PACKAGE, sha256_cert_fingerprints: prints },
  }] : [];
  return Response.json(body, { headers: { "Cache-Control": "public, max-age=300" } });
}
