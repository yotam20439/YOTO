import { one, q } from "./db";
import { publishLinks } from "./library";

/**
 * A first shelf of English cards, so visitors from abroad don't find an empty library (asked for on 3 Dec).
 * Each is a podcast's own public feed: adding one builds the card from the publisher's episodes, the daily
 * link check takes a card off the shelf if its feed stops giving audio, and it all runs once.
 */
const SHELF: { title: string; about: string; feed: string; ages: string[]; tags: string[]; theme: string }[] = [
  { title: "Circle Round", about: "Folktales from around the world, told as radio plays with music. From WBUR, ages 3-10.", feed: "https://rss.wbur.org/circleround/podcast", ages: ["3-6", "6-9"], tags: ["stories", "english"], theme: "stories" },
  { title: "Storynory", about: "Fairy tales, myths and classic stories, beautifully read. A new story most weeks.", feed: "https://www.storynory.com/feeds/stories", ages: ["3-6", "6-9"], tags: ["stories", "english"], theme: "forest" },
  { title: "Little Stories for Tiny People", about: "Gentle original stories with lovable animal characters, for car rides and bedtime.", feed: "https://www.littlestoriestinypeople.com/podcast.xml", ages: ["2-3", "3-6"], tags: ["stories", "sleep", "english"], theme: "meadow" },
  { title: "Sleep Tight Stories", about: "Calm bedtime stories and fairy tales, a new one every week.", feed: "https://feeds.megaphone.fm/STM6807571366", ages: ["3-6", "6-9"], tags: ["sleep", "stories", "english"], theme: "night" },
  { title: "Peace Out", about: "Relaxation stories with breathing and visualization, to help kids calm down.", feed: "https://peaceoutpodcast.libsyn.com/rss", ages: ["3-6", "6-9"], tags: ["sleep", "english"], theme: "sunset" },
  { title: "Noodle Loaf", about: "Music games and sing-alongs for little ones: rhythm, echo songs and movement.", feed: "https://feeds.megaphone.fm/ARML5219710822", ages: ["2-3", "3-6"], tags: ["songs", "learn", "english"], theme: "confetti" },
  { title: "Brains On!", about: "A science show for curious kids, answering big questions sent in by listeners.", feed: "https://feeds.megaphone.fm/LEME2532531912", ages: ["6-9"], tags: ["learn", "english"], theme: "space" },
  { title: "Wow in the World", about: "The latest wonders of science and discovery, with lots of laughs along the way.", feed: "https://rss.art19.com/wow-in-the-world", ages: ["6-9"], tags: ["learn", "english"], theme: "sky" },
];

export async function seedEnglishShelf(): Promise<number> {
  if (!(await one("insert into kv(k,v) values('seed_en_3dec',1) on conflict (k) do nothing returning v"))) return 0;
  const emails = (process.env.ADMIN_EMAILS || "").toLowerCase().split(/[,\s]+/).filter(Boolean);
  const admin = await one("select id from users where lower(email) = any($1) order by created_at limit 1", [emails]);
  if (!admin) { await q("delete from kv where k='seed_en_3dec'"); return 0; }
  let n = 0;
  for (const c of SHELF) {
    try {
      if (await one("select 1 from library where title=$1", [c.title])) continue;
      const id = await publishLinks(admin.id, c.title, c.about, c.theme, [c.feed]);
      await q("update library set ages=$2, tags=$3 where id=$1", [id, JSON.stringify(c.ages), JSON.stringify(c.tags)]);
      n++;
    } catch (e) { console.error("seed en", c.title, e); }
  }
  return n;
}
