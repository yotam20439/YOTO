import { createHash, randomBytes } from "node:crypto";
import { seal, isSealed, sealNext, tryUnseal, hasNextKey } from "./seal";
import { q, one } from "./db";

export const AUTH_SERVER = process.env.YOTO_AUTH_SERVER || "https://login.yotoplay.com";
export const API_SERVER = process.env.YOTO_API_SERVER || "https://api.yotoplay.com";
const SCOPE = "openid profile offline_access user:content:manage family:library:view";
export const DEFAULT_ICON = "yoto:#aUm9i3ex3qqAMYBv-i-O-pYMKuMJGICtR3Vhf289u2Q";

export const LIMITS = { tracks: 100, seconds: 5 * 3600, bytes: 500 * 1024 * 1024, trackSeconds: 3600, trackBytes: 100 * 1024 * 1024 };

function clientId(): string {
  const id = process.env.YOTO_CLIENT_ID;
  if (!id) throw new Error("YOTO_CLIENT_ID is not configured on the server");
  return id;
}
const b64url = (b: Buffer) => b.toString("base64url");

/** Where Yoto sends people back after login: must be an Allowed Callback URL in Yoto's developer console. */
export function redirectUri(origin: string) {
  return `${(process.env.YOTO_CALLBACK_BASE || process.env.APP_URL || origin).replace(/\/$/, "")}/api/yoto/callback`;
}

/** pick: always show Yoto's sign-in page. Without it Yoto silently reuses the account the browser is already signed in to,
 * so someone connected to the wrong Yoto account could never change it. */
export function buildAuthorize(origin: string, pick = false) {
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const state = b64url(randomBytes(16));
  const u = new URL(`${AUTH_SERVER}/authorize`);
  u.search = new URLSearchParams({
    audience: "https://api.yotoplay.com",
    scope: SCOPE,
    response_type: "code",
    client_id: clientId(),
    code_challenge: challenge,
    code_challenge_method: "S256",
    redirect_uri: redirectUri(origin),
    state,
    ...(pick ? { prompt: "login" } : {}),
  }).toString();
  return { url: u.toString(), verifier, state };
}

export type Tokens = { access_token: string; refresh_token: string; expires_in: number; id_token?: string };
export async function tokensFromCode(code: string, verifier: string, origin: string): Promise<Tokens> {
  const r = await fetch(`${AUTH_SERVER}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", client_id: clientId(), code_verifier: verifier, code, redirect_uri: redirectUri(origin) }),
  });
  if (!r.ok) throw new Error(`Yoto login failed: ${await r.text()}`);
  return (await r.json()) as Tokens;
}
export async function exchangeCode(userId: string, code: string, verifier: string, origin: string) {
  await saveTokens(userId, await tokensFromCode(code, verifier, origin));
}
export async function saveTokens(userId: string, d: Tokens) {
  await saveToken(userId, d.access_token, d.refresh_token, Date.now() + d.expires_in * 1000, emailOf(d.id_token) || await askEmail(d.access_token));
}

const cleanEmail = (v: any): string | null => (typeof v === "string" && v.length <= 200 && /^[^\s@]+@[^\s@]+$/.test(v) ? v : null);
/** The email of the Yoto account, from the id token (part of the "profile" permission). Null when Yoto doesn't send one. */
function emailOf(idToken?: string): string | null {
  try { return cleanEmail(JSON.parse(Buffer.from(String(idToken).split(".")[1], "base64url").toString("utf8")).email); } catch { return null; }
}
/** The same, by asking Yoto's sign-in server. Never fails: without an email the site just doesn't show one. */
async function askEmail(access: string): Promise<string | null> {
  try {
    const r = await fetch(`${AUTH_SERVER}/userinfo`, { headers: { Authorization: `Bearer ${access}`, Accept: "application/json" }, signal: AbortSignal.timeout(4000) });
    return r.ok ? cleanEmail(((await r.json()) as any).email) : null;
  } catch { return null; }
}

export type YotoAccount = { email: string; via: "google" | "apple" | "password" | null };
/**
 * Which Yoto account the site is connected to, so people notice when it isn't the one in their Yoto app.
 * Only for the person who connected it: a family member doesn't see the owner's email.
 * look: for connections made before the email was kept, ask Yoto (once per connection).
 */
export async function yotoAccount(userId: string, look = false): Promise<YotoAccount | null> {
  if ((await (await import("./family")).yotoUserOf(userId)) !== userId) return null;
  const read = () => one("select yoto_email, yoto_sub from yoto_tokens where user_id=$1 and refresh_token is not null", [userId]);
  let row = await read();
  if (!row) return null;
  if (row.yoto_email == null && look) {
    const access = await accessToken(userId).catch(() => null);
    const email = access ? await askEmail(access) : null;
    // an empty string: asked, and there is none
    if (access) await q("update yoto_tokens set yoto_email=$2 where user_id=$1 and yoto_email is null and yoto_sub is not distinct from $3", [userId, email ? seal(email) : "", row.yoto_sub]);
    row = await read();
  }
  const email = tryUnseal(row?.yoto_email);
  if (!email) return null;
  const sub = String(row?.yoto_sub || "");
  return { email, via: sub.startsWith("google") ? "google" : sub.startsWith("apple") ? "apple" : sub.startsWith("auth0|") ? "password" : null };
}

/** The Yoto account a token belongs to (the "sub" of the token, read without checking: Yoto made it for us just now). */
export function yotoSub(access: string): string | null {
  try { const p = JSON.parse(Buffer.from(access.split(".")[1], "base64url").toString("utf8")); return typeof p.sub === "string" ? p.sub : null; } catch { return null; }
}

async function saveToken(userId: string, access: string, refresh: string | null, expiresAt: number, email: string | null = null) {
  // with SESSION_SECRET_NEXT set, a copy sealed for the new server goes along (lib/seal.ts); without it, none is kept
  const keep = hasNextKey();
  await q(
    `insert into yoto_tokens(user_id,access_token,refresh_token,expires_at,yoto_sub,access_next,refresh_next,yoto_email) values($1,$2,$3,$4,$5,$6,$7,$9)
     on conflict (user_id) do update set access_token=$2, refresh_token=coalesce($3, yoto_tokens.refresh_token), expires_at=$4, yoto_sub=coalesce($5, yoto_tokens.yoto_sub),
       access_next=$6, refresh_next=case when $8 then coalesce($7, yoto_tokens.refresh_next) else null end,
       yoto_email=case when $9::text is not null then $9 when yoto_tokens.yoto_sub is not distinct from $5 then yoto_tokens.yoto_email else null end`,
    [userId, seal(access), refresh ? seal(refresh) : null, expiresAt, yotoSub(access), sealNext(access), sealNext(refresh), keep, email ? seal(email) : null],
  );
}

/** The move to Railway: tokens saved before SESSION_SECRET_NEXT was set get their copy for the new server. Cheap once done. */
export async function sealNextPass(): Promise<number> {
  if (!hasNextKey()) return 0;
  let n = 0;
  for (const t of await q("select user_id, access_token, refresh_token from yoto_tokens where access_next is null or (refresh_token is not null and refresh_next is null)")) {
    const a = tryUnseal(t.access_token), r = tryUnseal(t.refresh_token);
    if (a == null) continue;
    await q("update yoto_tokens set access_next=$2, refresh_next=$3 where user_id=$1", [t.user_id, sealNext(a), sealNext(r)]);
    n++;
  }
  return n;
}

/** A saved token as plain text: this server's own copy, else the copy kept for it by the old server (then saved as its own). */
async function readToken(row: any): Promise<{ access: string; refresh: string | null } | null> {
  const a = tryUnseal(row.access_token);
  if (a != null) return { access: a, refresh: tryUnseal(row.refresh_token) };
  const an = tryUnseal(row.access_next);
  if (an == null) return null;
  const rn = tryUnseal(row.refresh_next);
  await q("update yoto_tokens set access_token=$2, refresh_token=$3, access_next=null, refresh_next=null where user_id=$1", [row.user_id, seal(an), rn ? seal(rn) : null]);
  return { access: an, refresh: rn };
}

/** The Studio account connected to this Yoto account. Older connections are matched by reading their saved token. */
export async function userByYotoSub(sub: string): Promise<string | null> {
  const hit = await one("select user_id from yoto_tokens where yoto_sub=$1 order by expires_at desc limit 1", [sub]);
  if (hit) return hit.user_id;
  for (const t of await q("select user_id, access_token, access_next from yoto_tokens where yoto_sub is null")) {
    const s = yotoSub(tryUnseal(t.access_token) || tryUnseal(t.access_next) || "");
    if (s) await q("update yoto_tokens set yoto_sub=$2 where user_id=$1", [t.user_id, s]);
  }
  return (await one("select user_id from yoto_tokens where yoto_sub=$1 order by expires_at desc limit 1", [sub]))?.user_id || null;
}

export async function isConnected(userId: string): Promise<boolean> {
  sealOld();
  userId = await (await import("./family")).yotoUserOf(userId);
  return !!(await one("select 1 from yoto_tokens where user_id=$1 and refresh_token is not null", [userId]));
}

export async function disconnect(userId: string) {
  await q("delete from yoto_tokens where user_id=$1", [userId]);
}

export class YotoAuthError extends Error {}

/** Yoto refused to change or delete a card (403): almost always a card made while another Yoto account was connected. */
export const isOtherAccount = (e: any) => /^Yoto (\/content|delete) → 403\b/.test(String(e?.message));

/** Tokens saved before they were sealed: sealed now, once per server start. */
let sealedOld: Promise<void> | null = null;
function sealOld() {
  return (sealedOld ||= (async () => {
    for (const t of await q("select user_id, access_token, refresh_token from yoto_tokens where access_token not like 'enc:%' or refresh_token not like 'enc:%'")) {
      await q("update yoto_tokens set access_token=$2, refresh_token=$3 where user_id=$1", [t.user_id,
        isSealed(t.access_token) ? t.access_token : seal(t.access_token),
        t.refresh_token == null || isSealed(t.refresh_token) ? t.refresh_token : seal(t.refresh_token)]);
    }
  })().catch((e) => { sealedOld = null; console.error("seal tokens", e); }));
}

export async function accessToken(userId: string): Promise<string> {
  await sealOld();
  // a family member's cards go to the family owner's Yoto account
  const asked = userId;
  userId = await (await import("./family")).yotoUserOf(userId);
  const familyStuck = async () => {
    // a family member is waiting on the owner's Yoto login: tell the owner (once a day)
    if (asked === userId) return;
    const day = Math.floor(Date.now() / 864e5);
    if (!(await one(`insert into kv(k,v) values($1,$2) on conflict (k) do update set v=$2 where kv.v < $2 returning v`, [`famexp_${userId}`.slice(0, 80), day]))) return;
    const { notify } = await import("./push");
    await notify(userId, { title: "🔌 החיבור שלך ל-Yoto פג", body: "בני המשפחה מנסים ליצור כרטיסים. היכנסו לאתר וחברו מחדש את Yoto.", url: "/home", tag: "family-yoto" }).catch(() => 0);
  };
  const row = await one("select * from yoto_tokens where user_id=$1", [userId]);
  if (!row) { await familyStuck(); throw new YotoAuthError("Yoto is not connected"); }
  const plain = await readToken(row);
  if (!plain) {
    // sealed with a key this server doesn't have (a database copied from another server): connect Yoto again
    await q("update yoto_tokens set refresh_token=null, refresh_next=null where user_id=$1", [userId]);
    await familyStuck();
    throw new YotoAuthError("Yoto login unreadable");
  }
  const t: any = { ...row, access_token: plain.access, refresh_token: plain.refresh };
  if (Number(t.expires_at) > Date.now() + 60_000) return t.access_token;
  if (!t.refresh_token) { await familyStuck(); throw new YotoAuthError("Yoto login expired"); }
  const r = await fetch(`${AUTH_SERVER}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: clientId() }),
  });
  if (!r.ok) {
    if (r.status === 400 || r.status === 401 || r.status === 403) {
      await q("update yoto_tokens set refresh_token=null, refresh_next=null where user_id=$1", [userId]);
      await familyStuck();
      throw new YotoAuthError("Yoto login expired");
    }
    throw new Error(`Yoto token refresh failed (${r.status})`);
  }
  const d: any = await r.json();
  await saveToken(userId, d.access_token, d.refresh_token || null, Date.now() + d.expires_in * 1000, emailOf(d.id_token));
  return d.access_token;
}

async function api(userId: string, path: string, init: RequestInit = {}): Promise<any> {
  const token = await accessToken(userId);
  const r = await fetch(`${API_SERVER}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(init.headers || {}) },
  });
  if (r.status === 401) throw new YotoAuthError("Yoto rejected the login");
  if (!r.ok) throw new Error(`Yoto ${path} → ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const text = await r.text();
  return text ? JSON.parse(text) : {};
}

/** A raw GET (status and body), for looking into how Yoto answers a call. */
export async function rawGet(userId: string, path: string): Promise<{ status: number; body: string }> {
  const r = await fetch(`${API_SERVER}${path}`, { headers: { Authorization: `Bearer ${await accessToken(userId)}`, Accept: "application/json" } });
  return { status: r.status, body: await r.text() };
}

export async function getUploadUrl(userId: string): Promise<{ uploadUrl: string; uploadId: string }> {
  const d = await api(userId, "/media/transcode/audio/uploadUrl");
  return { uploadUrl: d.upload.uploadUrl, uploadId: d.upload.uploadId };
}

export async function putAudio(uploadUrl: string, body: Uint8Array | Buffer, contentType = "audio/mpeg") {
  const r = await fetch(uploadUrl, { method: "PUT", body: body as any, headers: { "Content-Type": contentType } });
  if (!r.ok) throw new Error(`Upload to Yoto storage failed (${r.status})`);
}

/** Returns the transcode record once done, or null while still working. */
export async function checkTranscode(userId: string, uploadId: string): Promise<any | null> {
  const token = await accessToken(userId);
  const r = await fetch(`${API_SERVER}/media/upload/${uploadId}/transcoded?loudnorm=false`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Transcode status ${r.status}`);
  const d: any = await r.json();
  return d?.transcode?.transcodedSha256 ? d.transcode : null;
}

export async function uploadIcon(userId: string, png: Buffer): Promise<string> {
  const d = await api(userId, "/media/displayIcons/user/me/upload?autoConvert=true", {
    method: "POST", headers: { "Content-Type": "image/png" }, body: png as any,
  });
  const id = d.displayIcon?.mediaId;
  if (!id) throw new Error("Icon upload returned no id");
  return `yoto:#${id}`;
}

export async function uploadCover(userId: string, png: Buffer): Promise<string> {
  const d = await api(userId, "/media/coverImage/user/me/upload?autoconvert=true&coverType=default", {
    method: "POST", headers: { "Content-Type": "image/png" }, body: png as any,
  });
  const url = d.coverImage?.mediaUrl;
  if (!url) throw new Error("Cover upload returned no url");
  return url;
}

export type BuiltTrack = { title: string; sha: string; info: any; icon?: string };

/** Creates (or replaces) a whole card in one request: every track, title and icon at once. */
export async function saveCard(userId: string, opts: { cardId?: string; title: string; tracks: BuiltTrack[]; coverUrl?: string }) {
  const chapters = opts.tracks.map((t, i) => {
    const key = String(i + 1).padStart(2, "0");
    const icon = t.icon || DEFAULT_ICON;
    const info = t.info || {};
    return {
      key, title: t.title, overlayLabel: String(i + 1), display: { icon16x16: icon },
      tracks: [{
        key, title: t.title, trackUrl: `yoto:#${t.sha}`, duration: info.duration, fileSize: info.fileSize,
        channels: info.channels, format: info.format, type: "audio", overlayLabel: String(i + 1), display: { icon16x16: icon },
      }],
    };
  });
  const duration = opts.tracks.reduce((s, t) => s + (t.info?.duration || 0), 0);
  const fileSize = opts.tracks.reduce((s, t) => s + (t.info?.fileSize || 0), 0);
  const body: any = {
    title: opts.title,
    content: { chapters },
    metadata: {
      media: { duration, fileSize, readableFileSize: Math.round((fileSize / 1024 / 1024) * 10) / 10 },
      ...(opts.coverUrl ? { cover: { imageL: opts.coverUrl } } : {}),
    },
  };
  if (opts.cardId) body.cardId = opts.cardId;
  const d = await api(userId, "/content", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return d.card?.cardId as string;
}

/** Everything in the user's family library (bought, shared with them, their own). */
export async function familyLibrary(userId: string): Promise<any> {
  return api(userId, "/card/family/library");
}

/** Saves a whole card as given (for edits of an existing card's content). */
export async function postContent(userId: string, card: any) {
  return api(userId, "/content", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(card) });
}

/** Deletes a Make-Your-Own card from the user's Yoto account. A card that is already gone counts as deleted. */
export async function deleteCard(userId: string, cardId: string) {
  const token = await accessToken(userId);
  const r = await fetch(`${API_SERVER}/content/${encodeURIComponent(cardId)}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
  if (r.status === 401) throw new YotoAuthError("Yoto rejected the login");
  if (!r.ok && r.status !== 404) throw new Error(`Yoto delete → ${r.status}`);
}

/** The user's own Make-Your-Own cards, as Yoto lists them. */
export async function listMine(userId: string): Promise<{ cardId: string; title: string; cover?: string }[]> {
  const d = await api(userId, "/content/mine");
  return (d.cards || []).map((c: any) => ({ cardId: c.cardId, title: c.title || "", cover: c.metadata?.cover?.imageL }));
}
/** The user's cards including deleted ones (to bring a deleted card back). */
export async function listMineWithDeleted(userId: string): Promise<any[]> {
  return (await api(userId, "/content/mine?showdeleted=true")).cards || [];
}
/** One card with its chapters (titles, icons, durations). */
export async function getContent(userId: string, cardId: string): Promise<any> {
  return (await api(userId, `/content/${encodeURIComponent(cardId)}`)).card || {};
}
/** Icons the user uploaded themselves: mediaId → image url. */
export async function myIcons(userId: string): Promise<Map<string, string>> {
  const d = await api(userId, "/media/displayIcons/user/me").catch(() => ({}));
  return new Map((d.displayIcons || []).filter((x: any) => x.mediaId && x.url).map((x: any) => [x.mediaId, x.url]));
}

/** Fresh, signed, playable URLs for every track of a card the user owns (they expire, so ask right before use). */
export async function playableTracks(userId: string, cardId: string): Promise<{ title: string; url: string; duration: number; icon?: string }[]> {
  let c: any;
  try { c = (await api(userId, `/content/${encodeURIComponent(cardId)}?playable=true`)).card || {}; }
  catch (e: any) {
    // a card someone shared with the user isn't theirs to read through /content (403); /card gives its playable tracks
    if (!/→ 403/.test(String(e?.message))) throw e;
    c = (await api(userId, `/card/${encodeURIComponent(cardId)}`)).card || {};
  }
  const out: { title: string; url: string; duration: number; icon?: string }[] = [];
  for (const ch of c.content?.chapters || []) for (const t of ch.tracks || []) {
    out.push({ title: ch.title || t.title || "", url: String(t.trackUrl || ""), duration: Number(t.duration || 0), icon: ch.display?.icon16x16 || t.display?.icon16x16 });
  }
  return out;
}
