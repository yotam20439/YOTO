import { tryUnseal } from "./seal";
import { one, q } from "./db";
import { EV_LABEL } from "./ev-labels";

/**
 * Everything the site keeps about one person, for the admin's user page and for answering
 * "what do you have about me?". Secrets stay out: the password hash, the helper's key,
 * the Yoto tokens and the push keys are shown only as "exists".
 */
export async function userReport(id: string) {
  const u: any = await one(`select id, email, name, created_at, country, lang, kid_age, weekly, blocked, helper_seen,
      (helper_key is not null) as has_helper_key from users where id=$1`, [id]);
  if (!u) return null;
  const visitors = (await q("select distinct visitor from events where user_id=$1 and visitor is not null", [id])).map((r) => r.visitor);
  const [yoto, cards, jobs, shared, likes, reports, requests, invites, recs, push, presence] = await Promise.all([
    one("select (refresh_token is not null) as linked, expires_at, yoto_email from yoto_tokens where user_id=$1", [id]),
    q(`select id, title, status, yoto_card_id, follow, follow_added, theme, created_at,
        (select count(*) from items i where i.job_id=c.job_id and i.card_idx=c.idx and i.included) as tracks,
        (select j.imported from jobs j where j.id=c.job_id) as "importedFromYoto"
      from cards c where user_id=$1 order by created_at desc`, [id]),
    q(`select j.id, j.title, j.status, j.share, j.auto, j.created_at,
        coalesce((select json_agg(json_build_object('url', s.url, 'kind', s.kind, 'status', s.status, 'error', s.error) order by s.created_at) from sources s where s.job_id=j.id), '[]') as sources
      from jobs j where j.user_id=$1 order by j.created_at desc`, [id]),
    q("select id, title, hidden, adds, likes, created_at from library where owner=$1 order by created_at desc", [id]),
    q("select l.entry_id, lib.title, l.created_at from library_likes l left join library lib on lib.id=l.entry_id where l.user_id=$1 order by l.created_at desc", [id]),
    q("select r.entry_id, lib.title, r.reason, r.created_at from library_reports r left join library lib on lib.id=r.entry_id where r.user_id=$1", [id]),
    q("select id, text, votes, done_entry, created_at from library_requests where user_id=$1 order by created_at desc", [id]),
    q("select id, note, uses, created_at, expires_at from invites where user_id=$1 order by created_at desc", [id]),
    q("select id, title, from_name, bytes, status, created_at from invite_recs where user_id=$1 order by created_at desc", [id]),
    q("select ua, created_at from push_subs where user_id=$1 order by created_at desc", [id]),
    q("select path, mobile, lang, country, ts from presence where user_id=$1 order by ts desc limit 5", [id]),
  ]);
  // what they did: every event of theirs, and of their devices before they signed up
  const evWhere = "(user_id=$1 or (user_id is null and visitor = any($2::text[])))";
  const [byType, byDay, pages, firstLast, recent] = await Promise.all([
    q(`select type, count(*)::int as n, min(ts) as first, max(ts) as last from events where ${evWhere} group by type order by n desc`, [id, visitors]),
    q(`select to_char(ts at time zone 'Asia/Jerusalem', 'YYYY-MM-DD') as day, count(*)::int as n from events where ${evWhere} group by 1 order by 1 desc limit 60`, [id, visitors]),
    q(`select path, count(*)::int as n from events where ${evWhere} and type='pageview' group by path order by n desc limit 15`, [id, visitors]),
    one(`select min(ts) as first, max(ts) as last, count(*)::int as n from events where ${evWhere}`, [id, visitors]),
    q(`select ts, type, path, meta from events where ${evWhere} order by ts desc limit 200`, [id, visitors]),
  ]);
  const count = (t: string) => byType.find((r: any) => r.type === t)?.n || 0;
  const summary = {
    firstSeen: firstLast?.first || u.created_at, lastSeen: firstLast?.last || null, events: firstLast?.n || 0,
    activeDays: byDay.length, pageviews: count("pageview"), logins: count("login"),
    cardsMade: cards.filter((c: any) => c.status === "done").length, cardsFollowing: cards.filter((c: any) => c.follow).length,
    linksPasted: jobs.reduce((a: number, j: any) => a + (j.sources?.length || 0), 0),
    shared: shared.length, likes: likes.length, addedFromLibrary: count("library_add"),
    recordings: recs.length, invites: invites.length, devices: visitors.length, pushDevices: push.length,
  };
  return {
    generatedAt: new Date().toISOString(),
    profile: { ...u, yoto: { linked: !!yoto?.linked, email: tryUnseal(yoto?.yoto_email) || null }, visitorIds: visitors as string[] } as any,
    summary,
    activity: { byType: byType.map((r: any) => ({ ...r, label: EV_LABEL[r.type] || r.type })), byDay, pages, recent },
    cards, jobs, library: { shared, likes, reports, requests },
    family: await (await import("./family")).familyOf(id).then((f) => f && { role: f.me, owner: f.ownerName, members: f.members.map((m) => m.name) }).catch(() => null),
    siteRole: (await import("./track")).roleOf(u.email),
    emails: await one("select email_ok as \"agreedToEmails\", email_ok_at as \"agreedOrChangedAt\", email_unsub as \"askedToStop\" from users where id=$1", [id]).then(async (e) => ({ ...e, sent: await q("select kind, ts from email_log where user_id=$1", [id]) })),
    studioLevel: await (await import("./levels")).userLevel(id).then((l) => ({ level: l.name, points: l.score, sharedToLibrary: l.shares, stars: l.stars })).catch(() => null),
    homeCardsDismissed: await q("select key, at from feed_dismiss where user_id=$1 order by at desc", [id]),
    messagesFromAdmin: await q("select kind, text, entry_title, created_at, read_at from user_msgs where user_id=$1 order by created_at desc", [id]),
    cardsSentToMe: await q("select title, status, created_at, done_at from card_gifts where to_user=$1 order by created_at desc", [id]).catch(() => []),
    cardsISent: await q("select title, status, created_at, done_at from card_gifts where from_user=$1 order by created_at desc", [id]).catch(() => []),
    reportsAboutTheirCards: await q("select l.title, r.reason, r.created_at from library_reports r join library l on l.id=r.entry_id where l.owner=$1 order by r.created_at desc", [id]),
    recordings: { invites, recordings: recs }, notifications: { weekly: u.weekly, devices: push }, presence,
    radioTest: await one("select status, invited_at, answered_at, last_at, plays, minutes from radio_testers where user_id=$1", [id]).catch(() => null),
    radioFeedback: await q("select rating, places, text, created_at from radio_feedback where user_id=$1 order by created_at desc", [id]).catch(() => []),
    personalCards: await q("select child_name, age, loves, occasion, details, status, note, created_at from personal_requests where user_id=$1 order by created_at desc", [id]).catch(() => []),
  };
}
export type UserReport = NonNullable<Awaited<ReturnType<typeof userReport>>>;

/** A plain-language summary in Hebrew, to read or paste into a reply. */
export function summaryText(r: UserReport): string {
  const s = r.summary, p = r.profile;
  const d = (x: any) => (x ? new Date(x).toLocaleDateString("he-IL", { timeZone: "Asia/Jerusalem" }) : "—");
  const lines = [
    `${p.name} (${p.email}) נרשם/ה ב-${d(p.created_at)}. מזהה משתמש: ${p.id}.`,
    `ביקור ראשון: ${d(s.firstSeen)}. ביקור אחרון: ${d(s.lastSeen)}. ימים פעילים: ${s.activeDays}. צפיות בעמודים: ${s.pageviews}.`,
    `${p.yoto.linked ? "חשבון Yoto מחובר." : "חשבון Yoto לא מחובר."} הודבקו ${s.linksPasted} קישורים, נוצרו ${s.cardsMade} כרטיסים${s.cardsFollowing ? `, ${s.cardsFollowing} מהם מתעדכנים לבד` : ""}.`,
    `בספרייה: ${s.shared} כרטיסים ששיתף/ה, ${s.addedFromLibrary} שהוסיף/ה, ${s.likes} שאהב/ה.`,
    s.invites || s.recordings ? `קישורי הקלטה: ${s.invites}, הקלטות שהתקבלו: ${s.recordings}.` : "",
    `התראות: ${s.pushDevices ? `${s.pushDevices} מכשירים` : "לא הופעלו"}${r.notifications.weekly ? "" : ", ההתראה על כרטיסים חדשים כבויה"}. מכשירים שזוהו: ${s.devices}.`,
    p.country ? `מדינה אחרונה שזוהתה: ${p.country}.` : "",
    p.blocked ? "המשתמש/ת חסום/ה." : "",
  ];
  return lines.filter(Boolean).join("\n");
}
