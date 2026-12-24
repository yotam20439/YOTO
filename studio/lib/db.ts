// Tiny database layer: Neon Postgres (Vercel), ordinary Postgres (Railway), PGlite (in-process) for local testing.
// Set DATABASE_URL (Vercel's Neon integration does this). "pglite:<dir>" uses PGlite.
type Row = Record<string, any>;
type Query = (text: string, params?: any[]) => Promise<Row[]>;

let queryFn: Query | null = null;
let schemaReady: Promise<void> | null = null;

async function getQuery(): Promise<Query> {
  if (queryFn) return queryFn;
  // a pasted address can carry invisible marks (e.g. right-to-left marks from a Hebrew screen), quotes, spaces or a
  // "DATABASE_URL=" prefix; keep just the address so the database still connects
  const url = (process.env.DATABASE_URL || process.env.POSTGRES_URL || "")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\s]/g, "").replace(/^DATABASE_URL=/, "").replace(/^["']|["']$/g, "");
  if (!url) throw new Error("DATABASE_URL is not set");
  if (url.startsWith("pglite:")) {
    const { PGlite } = await import("@electric-sql/pglite");
    const g = globalThis as any; // one shared local DB per process (pages and API routes are separate bundles)
    const db = (g.__pglite ??= new PGlite(url.slice("pglite:".length) || undefined));
    queryFn = async (text, params = []) => (await db.query(text, params)).rows as Row[];
  } else if (/\.neon\.tech(?::\d+)?\//.test(url)) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    queryFn = async (text, params = []) => (await sql.query(text, params)) as Row[];
  } else {
    // any other Postgres (Railway's own database): a small pool of ordinary connections on this long-lived server
    const { Pool } = (await import("pg")).default as typeof import("pg");
    const g = globalThis as any; // one pool per process (pages and API routes are separate bundles)
    const internal = /\.railway\.internal(?::\d+)?\//.test(url) || /sslmode=disable/.test(url);
    const pool: import("pg").Pool = (g.__pgpool ??= new Pool({ connectionString: url, max: 8, idleTimeoutMillis: 30_000,
      ssl: internal ? undefined : { rejectUnauthorized: false } }));
    queryFn = async (text, params = []) => (await pool.query(text, params)).rows as Row[];
  }
  return queryFn;
}

const SCHEMA = [
  `create table if not exists users (
     id text primary key, email text unique not null, name text not null,
     pass_hash text not null, helper_key text unique not null, helper_seen bigint default 0,
     created_at timestamptz default now())`,
  `create table if not exists yoto_tokens (
     user_id text primary key references users(id) on delete cascade,
     access_token text not null, refresh_token text, expires_at bigint not null)`,
  `create table if not exists jobs (
     id text primary key, user_id text not null references users(id) on delete cascade,
     title text not null default '', status text not null, created_at timestamptz default now(),
     updated_at timestamptz default now(), last_tick bigint default 0)`,
  `create table if not exists sources (
     id text primary key, job_id text not null references jobs(id) on delete cascade,
     url text not null, kind text not null, status text not null, label text default '',
     error text default '', created_at timestamptz default now())`,
  `create table if not exists items (
     id text primary key, job_id text not null references jobs(id) on delete cascade,
     source_id text, pos int not null, card_idx int not null default 0,
     title text not null, url text not null, kind text not null,
     duration int default 0, bytes bigint default 0, included boolean default true,
     status text not null default 'pending', upload_id text, sha text, info jsonb,
     icon text, error text default '', attempts int default 0, updated_at bigint default 0)`,
  `create table if not exists cards (
     id text primary key, job_id text not null references jobs(id) on delete cascade,
     user_id text not null, idx int not null, title text not null,
     status text not null default 'planned', yoto_card_id text, error text default '',
     cover_png text, icons jsonb, created_at timestamptz default now())`,
  `create table if not exists icon_png (
     id text primary key, png text not null)`,
  `create table if not exists events (
     id bigserial primary key, ts timestamptz not null default now(), type text not null,
     user_id text, visitor text, path text, meta jsonb)`,
  `create index if not exists events_ts on events(ts)`,
  `alter table cards add column if not exists theme text`,
  `alter table cards add column if not exists photo text`,
  `alter table cards add column if not exists updated_at bigint default 0`,
  `alter table cards add column if not exists exact_cover boolean default false`,
  `alter table cards add column if not exists follow boolean default false`,
  `alter table jobs add column if not exists alerted boolean default false`,
  `create table if not exists push_subs (endpoint text primary key, user_id text not null, keys jsonb not null, ua text default '', created_at timestamptz default now())`,
  `alter table cards add column if not exists follow_checked bigint default 0`,
  `alter table cards add column if not exists shared_from text`,
  `alter table cards add column if not exists no_library boolean default false`,
  `alter table cards add column if not exists follow_added int default 0`,
  `alter table jobs add column if not exists share boolean default false`,
  `alter table jobs add column if not exists lib text`,
  `create table if not exists library (
     id text primary key, owner text not null, title text not null, about text default '', theme text,
     cover_png text, tracks jsonb, links jsonb, adds int not null default 0, hidden boolean not null default false,
     source_card text unique, created_at timestamptz default now(), updated_at bigint default 0)`,
  `alter table library add column if not exists preview jsonb`,
  `alter table library add column if not exists yoto_card text`,
  `alter table library add column if not exists stored jsonb`,
  `alter table library add column if not exists stored_bytes bigint default 0`,
  `alter table library add column if not exists store_state text default 'pending'`,
  `alter table library add column if not exists store_at bigint default 0`,
  `alter table library add column if not exists store_error text`,
  `alter table library add column if not exists likes int not null default 0`,
  `alter table library add column if not exists links_checked bigint default 0`,
  `alter table library add column if not exists links_error text`,
  // each age card gets its own background; the two kindergarten cards become "גנים" and "כיתות א'-ב'"
  `create table if not exists library_requests (id text primary key, user_id text not null, text text not null, votes int not null default 0, done_entry text, done_by text, done_at timestamptz, created_at timestamptz default now())`,
  `create table if not exists request_votes (request_id text not null, user_id text not null, primary key (request_id, user_id))`,
  // a card sent privately to the people who asked for it (lib/gifts.ts): it never goes through the public library
  `create table if not exists card_gifts (id text primary key, from_user text not null, to_user text not null, card_id text not null, request_id text, title text not null, status text not null default 'offered', job_id text, created_at timestamptz default now(), done_at timestamptz, unique (card_id, to_user))`,
  `create index if not exists card_gifts_to on card_gifts(to_user)`,
  `alter table library_requests add column if not exists done_private boolean not null default false`,
  `create table if not exists library_likes (entry_id text not null, user_id text not null, created_at timestamptz default now(), primary key (entry_id, user_id))`,
  `update library set hidden=true where not hidden and (coalesce(tracks::text,'') ~* '"kind": ?"youtube"|youtube\\.com|youtu\\.be' or coalesce(links::text,'') ~* 'youtube\\.com|youtu\\.be')`,
  `create table if not exists yoto_icons (
     media_id text primary key, title text not null default '', tags jsonb, url text, fetched bigint not null)`,
  `alter table users add column if not exists lang text`,
  `alter table jobs add column if not exists ticked_at bigint default 0`,
  `alter table jobs add column if not exists auto boolean default false`,
  `alter table jobs add column if not exists reminded boolean default false`,
  `alter table users add column if not exists kid_age text`,
  `alter table library add column if not exists ages jsonb`,
  `alter table library add column if not exists pick boolean not null default false`,
  `create table if not exists library_reports (entry_id text not null, user_id text not null, reason text, created_at timestamptz default now(), primary key (entry_id, user_id))`,
  `alter table users add column if not exists blocked boolean not null default false`,
  `alter table yoto_tokens add column if not exists yoto_sub text`,
  `alter table yoto_tokens add column if not exists yoto_email text`,
  `alter table yoto_tokens add column if not exists access_next text`,
  `alter table yoto_tokens add column if not exists refresh_next text`,
  `create table if not exists kv (k text primary key, v bigint not null default 0)`,
  `create table if not exists families (id text primary key, owner_id text not null unique, created_at timestamptz not null default now())`,
  `create table if not exists family_members (family_id text not null, user_id text not null unique, role text not null default 'member', joined_at timestamptz not null default now(), primary key (family_id, user_id))`,
  `create table if not exists family_invites (token text primary key, family_id text not null, created_by text not null, created_at timestamptz not null default now(), used_by text, used_at timestamptz)`,
  `create table if not exists posts (id bigserial primary key, title text not null, body text, icon text, url text, created_at timestamptz not null default now())`,
  `alter table posts add column if not exists audience jsonb`,
  `alter table users add column if not exists role text`,
  `alter table cards add column if not exists yoto_user text`,
  `alter table jobs add column if not exists imported boolean not null default false`,
  `alter table cards add column if not exists yoto_source text`,
  `alter table users add column if not exists email_ok boolean not null default false`,
  `alter table users add column if not exists email_ok_at bigint`,
  `alter table users add column if not exists email_unsub boolean not null default false`,
  `alter table users add column if not exists email_asked bigint`,
  `create table if not exists email_log (user_id text not null, kind text not null, ts bigint not null, primary key (user_id, kind))`,
  `alter table posts add column if not exists in_feed boolean not null default true`,
  `create table if not exists feed_dismiss (user_id text not null, key text not null, at timestamptz not null default now(), primary key (user_id, key))`,
  `create table if not exists user_msgs (id bigserial primary key, user_id text not null, kind text not null default 'note', text text not null, entry_id text, entry_title text, created_at timestamptz not null default now(), read_at timestamptz)`,
  `create table if not exists admin_notes (id bigserial primary key, title text not null, body text, url text, sent boolean not null default false, at timestamptz not null default now())`,
  `create table if not exists presence (visitor text primary key, user_id text, path text, mobile boolean, lang text, ts timestamptz not null default now())`,
  `create index if not exists presence_ts on presence(ts)`,
  `alter table presence add column if not exists country text`,
  `alter table users add column if not exists country text`,
  `create index if not exists items_job on items(job_id, pos)`,
  `create index if not exists cards_user on cards(user_id, created_at)`,
  // topics for the library (stories, songs, sleep…), set by hand or guessed from the name
  `alter table library add column if not exists tags jsonb`,
  // the site's own productions (narrated with ElevenLabs): their audio is never given back to make room
  `alter table library add column if not exists original boolean not null default false`,
  `alter table users add column if not exists weekly boolean not null default true`,
  `alter table users add column if not exists newcards_at timestamptz`,
  // a link a parent sends to grandma: she records a story with no account, and the parent adds it to a card
  `create table if not exists invites (id text primary key, user_id text not null references users(id) on delete cascade,
     note text default '', created_at timestamptz default now(), expires_at timestamptz not null, uses int not null default 0)`,
  `create table if not exists invite_recs (id text primary key, invite_id text not null, user_id text not null references users(id) on delete cascade,
     title text not null, from_name text default '', pathname text not null, bytes bigint default 0, status text not null default 'new', created_at timestamptz default now())`,
  `create index if not exists invite_recs_user on invite_recs(user_id, created_at)`,
  `create table if not exists originals (id text primary key, title text not null, about text default '', ages jsonb, tags jsonb, theme text,
     voice text not null, model text not null, segments jsonb not null, chars int not null default 0, status text not null default 'draft',
     done int not null default 0, tracks jsonb, entry_id text, error text, created_at timestamptz default now(), updated_at bigint default 0)`,
  // the studio: characters (voice, fixed opening and closing, background), background sounds, and series of episodes
  `create table if not exists characters (id text primary key, name text not null, voice text not null, model text not null,
     opening text default '', closing text default '', music_bed text, waves_bed text, mix jsonb, photo text, icon text,
     created_at timestamptz default now())`,
  `create table if not exists beds (id text primary key, name text not null, kind text not null, path text not null,
     bytes bigint default 0, duration int default 0, created_at timestamptz default now())`,
  `create table if not exists series (id text primary key, title text not null, about text default '', ages jsonb, tags jsonb, theme text,
     character_id text, entry_id text, photo text, created_at timestamptz default now(), updated_at bigint default 0)`,
  `alter table originals add column if not exists series_id text`,
  `alter table originals add column if not exists ep int`,
  `alter table originals add column if not exists character_id text`,
  `alter table originals add column if not exists mixed jsonb`,
  `alter table originals add column if not exists publish_at bigint`,
  `alter table originals add column if not exists photo text`,
  `alter table library add column if not exists series_id text`,
  // 'hide': hidden by its owner (or the admin) with the hide button, and can be shown again; any other hiding leaves it null
  `alter table library add column if not exists hidden_by text`,
  // why the admin turned a shared card down (lib/review-reasons.ts), told to the owner
  `alter table library add column if not exists review_reason text`,
  // when the password last changed: sign-ins from before it stop working (lib/auth currentUser)
  `alter table users add column if not exists pw_changed_at bigint`,
  // the daily copyright look over all cards (lib/rights.ts): one row per card and reason; status 'ok' once the admin cleared it
  // visits grouped into sessions (lib/sessions.ts): a session ends after 30 minutes without a page view or a ping
  `create table if not exists sessions (id text primary key, visitor text not null, user_id text, mobile boolean, pages int not null default 1, started timestamptz not null default now(), last_seen timestamptz not null default now())`,
  `create index if not exists sessions_visitor on sessions(visitor, last_seen)`,
  `create index if not exists sessions_started on sessions(started)`,
  // the site's own CPU meter (lib/cpu.ts): processor milliseconds per day, overall ('all') and per kind of work
  `create table if not exists cpu_usage (day date not null, part text not null, ms bigint not null default 0, primary key (day, part))`,
  // covers redrawn after the fix for track icons drawn as stars (lib/ownerfix.ts redrawCovers)
  `alter table cards add column if not exists cover_redrawn boolean`,
  // short polls on the home page (lib/poll.ts): one vote per user per poll, which they can change
  `create table if not exists poll_votes (poll text not null, user_id text not null, choice text not null, at timestamptz not null default now(), primary key (poll, user_id))`,
  `create table if not exists rights_flags (card_id text not null, rule text not null, level text not null, detail text not null default '', status text not null default 'new', at timestamptz not null default now(), seen_at timestamptz not null default now(), primary key (card_id, rule))`,
  `create table if not exists backups (id text primary key, pathname text not null, bytes bigint not null, rows jsonb not null,
     created_at timestamptz default now(), checked_at timestamptz, check_ok boolean, check_note text)`,
  // a mix: one card made of tracks picked from the user's other cards (private: never offered to the library)
  `alter table jobs add column if not exists mix boolean not null default false`,
  // the personal-card pilot: a family asks for a story made for their child; the admin makes it in the studio and sends it to their Yoto
  `create table if not exists personal_requests (id text primary key, user_id text not null references users(id) on delete cascade,
     child_name text not null, age text default '', loves text default '', occasion text default '', details text default '',
     status text not null default 'new', original_id text, job_id text, note text default '', created_at timestamptz default now(), updated_at bigint default 0)`,
  // small text settings the admin changes from the site (the donation link)
  `create table if not exists settings (k text primary key, v text not null, updated_at bigint default 0)`,
  `create index if not exists personal_requests_user on personal_requests(user_id, created_at)`,
  // the podcast's own artwork (from its feed), for the "podcast picture" cover
  `alter table sources add column if not exists image text`,
  `alter table sources add column if not exists art_checked bigint`,
  `alter table library add column if not exists art text`,
  `alter table library add column if not exists art_checked bigint`,
  // trying out the kids' radio, by invitation: status invited | yes | no | out (lib/radio-test)
  `create table if not exists radio_testers (user_id text primary key references users(id) on delete cascade, status text not null default 'invited', text text not null default '',
     invited_at timestamptz not null default now(), answered_at timestamptz, last_at timestamptz, plays int not null default 0, minutes int not null default 0, asked boolean not null default false)`,
  `create table if not exists radio_feedback (id bigserial primary key, user_id text not null references users(id) on delete cascade, rating int, places text not null default '', text text not null default '', created_at timestamptz not null default now())`,
];

export async function q(text: string, params: any[] = []): Promise<Row[]> {
  const run = await getQuery();
  if (!schemaReady) {
    schemaReady = (async () => {
      for (const s of SCHEMA) {
        // two servers starting at once may both create a new table: the loser's "already exists" is fine
        try { await run(s); } catch (e: any) { if (!["23505", "42P07", "42710"].includes(e?.code)) throw e; }
      }
    })().catch((e) => {
      schemaReady = null;
      throw e;
    });
  }
  await schemaReady;
  return run(text, params);
}

export async function one(text: string, params: any[] = []): Promise<Row | null> {
  const rows = await q(text, params);
  return rows[0] ?? null;
}

export function newId(prefix = ""): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return prefix + Buffer.from(b).toString("base64url");
}
