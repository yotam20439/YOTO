// Hebrew (and English) words → English concepts, used to match track titles against the
// tags/titles of Yoto's official icon library. One line per concept group: "hebrew words = english concepts".
// Hebrew words match with common one-letter prefixes (ה ו ב ל מ ש כ) and plural/suffix endings.
const RAW = `
כלב כלבה כלבלב כלבים גור = dog puppy pet
חתול חתולה חתלתול חתולים מיאו = cat kitten pet
ארנב ארנבת ארנבון שפן שפנפן באני = rabbit bunny
סוס סוסה סייח פוני = horse pony
פרה פרות עגל = cow farm
כבש כבשה טלה כבשים = sheep lamb farm
עז עזים תיש גדי = goat farm
חזיר חזרזיר = pig farm
תרנגול תרנגולת אפרוח ביצה = chicken rooster chick egg farm
ברווז ברווזון ברווזים = duck
אווז = goose bird
ציפור ציפורים ציפורה דרור יונה עפרוני = bird
ינשוף = owl bird night
תוכי = parrot bird
פינגווין = penguin
דג דגים דגיג דגיגון = fish sea
כריש = shark sea
לוויתן = whale sea
דולפין = dolphin sea
תמנון = octopus sea
סרטן = crab sea
צב צבים = turtle tortoise
צפרדע צפרדעים = frog
נחש = snake
תנין = crocodile
לטאה זיקית = lizard
דינוזאור דינו = dinosaur dino
דרקון = dragon
חד-קרן חדקרן יוניקורן = unicorn
אריה לביאה גור-אריות = lion
נמר טיגריס = tiger
פיל פילה פילון פילפילון = elephant
ג'ירפה גירפה = giraffe
זברה = zebra
קוף קופים = monkey
דב דוב דובי דובון דובים = bear teddy
פנדה = panda bear
שועל שועלה = fox
זאב זאבה = wolf
קיפוד = hedgehog
סנאי = squirrel
עכבר עכברה עכברון = mouse
איל אייל צבי = deer
גמל = camel
ארנבת-ים כלב-ים = seal
פרפר פרפרים = butterfly
דבורה דבורים = bee honey
חיפושית פרת-משה-רבנו = ladybug bug
נמלה נמלים = ant bug
עכביש = spider
זבוב = fly bug
תולעת זחל = caterpillar worm
חלזון = snail
חיה חיות בעלי-חיים = animal animals zoo
חווה = farm barn tractor
גן-חיות = zoo animals
ירח לבנה סהר = moon night
כוכב כוכבים = star stars
שמש = sun
ענן עננים = cloud
גשם טיפה = rain umbrella
שלג = snow snowman winter
קשת = rainbow
רוח סערה = wind storm
ברק רעם = lightning storm
קיץ = summer sun beach
חורף = winter snow
סתיו שלכת = autumn leaf
אביב = spring flower
עץ עצים יער = tree forest
פרח פרחים ורד רקפת כלנית = flower
עלה עלים = leaf
דשא גינה גן = garden grass flower
הר הרים = mountain
ים חוף גלים = sea beach wave ocean
מדבר = desert cactus
אי = island
נהר אגם = river lake water
מים = water
אש מדורה = fire
לילה ליל = night moon
בוקר = morning sun
ערב שקיעה = sunset evening
שינה לישון נרדם נרדמת חלום חלומות ערש נומי = sleep bed pillow dream night
מיטה = bed sleep
אמבטיה מקלחת = bath bubbles
בית בתים = house home
טירה ארמון = castle
מלך = king crown
מלכה = queen crown
נסיך נסיכה = princess prince crown castle
אביר = knight castle
פיה פיות = fairy wand magic
מכשפה מכשף קוסם קסם קסום = witch wizard magic wand
מפלצת מפלצות = monster
רובוט = robot
חייזר = alien space
חלל אסטרונאוט = space rocket astronaut planet
טיל חללית = rocket space
פירט פיראט שודד-ים = pirate ship treasure
אוצר = treasure chest
גיבור גיבורה = hero superhero
ענק = giant
גמד גמדים = gnome
רוח-רפאים = ghost
מכונית אוטו רכב = car
אוטובוס = bus
רכבת = train
מטוס = plane airplane
אופניים = bicycle bike
משאית = truck
טרקטור = tractor farm
מסוק = helicopter
סירה ספינה אונייה = boat ship
כבאית כבאי = fire truck firefighter
אמבולנס = ambulance
שוטר = police
רופא רופאה = doctor
אחות = nurse
טבח טבחית = chef cook
מורה = teacher school
גנן = gardener garden
דוור = mail letter
אמא אמהות = mother mum heart family
אבא = father dad family
סבא = grandfather grandpa family
סבתא = grandmother grandma family
אח אחות אחים = brother sister family
תינוק תינוקת = baby
משפחה = family
חבר חברה חברים חברות = friend friends
ילד ילדה ילדים = child kids
אוכל ארוחה = food
עוגה עוגות = cake
יום-הולדת הולדת = birthday cake party balloon
גלידה = ice cream
עוגיה עוגיות = cookie
שוקולד ממתק ממתקים סוכריה = chocolate candy sweets
לחם חלה = bread
פיצה = pizza
תפוח תפוחים = apple fruit
בננה = banana fruit
תות תותים = strawberry fruit
אבטיח = watermelon fruit
ענבים = grapes fruit
תפוז = orange fruit
גזר = carrot vegetable
עגבניה = tomato vegetable
מלפפון = cucumber vegetable
אפונה עדשה עדשים = pea peas vegetable
בצל = onion vegetable
תירס = corn
דבש = honey bee
חלב = milk
ביצת-עין מחבת פנקייק = pancake breakfast egg pan
תה קפה = tea cup
שיר שירים זמר שירה מנגינה = music song note sing
מוזיקה = music note
תוף תופים = drum music
גיטרה = guitar music
פסנתר = piano music
חליל = flute music
כינור = violin music
ריקוד לרקוד רוקדים = dance music
מסיבה = party balloon
בלון בלונים = balloon party
מתנה מתנות = present gift
רדיו = radio
טלוויזיה = tv television
טלפון = phone
מחשב = computer
ספר ספרים סיפור סיפורים = book story
מכתב = letter mail
ציור צבעים = paint art crayon
שעון = clock time
מפתח = key
כדור = ball sport
כדורגל = football soccer ball
כדורסל = basketball ball
שחייה בריכה = swimming pool
ספורט = sport
משחק משחקים = game toy play
צעצוע צעצועים = toy
בובה בובות = doll toy
קוביות = blocks toy
פאזל = puzzle
לגו = lego blocks
נדנדה מגלשה = playground swing
גן-שעשועים = playground
בית-ספר כיתה = school
גן-ילדים = kindergarten school
ילקוט = backpack school
עיפרון = pencil school
נעל נעליים = shoe
כובע = hat
משקפיים = glasses
מטריה = umbrella rain
שמח שמחה = happy smile
עצוב עצובה = sad
כועס = angry
פחד מפחד פוחד = scared
צחוק מצחיק = laugh funny
אהבה אוהב = love heart
לב = heart love
תודה = thank you heart
נשיקה = kiss heart
חיבוק = hug heart
שלום = hello wave
לילה-טוב = good night moon sleep
שבת = shabbat candles
נר נרות = candle
חנוכה סביבון = hanukkah dreidel candles
פסח מצה = passover
פורים = purim costume mask
תחפושת = costume mask
ראש-השנה = new year apple honey
סוכות סוכה = sukkot
שבועות = shavuot
טו-בשבט = tree
יום-העצמאות = flag israel
דגל = flag
ישראל = israel flag
חג = holiday party
קרקס ליצן = circus clown
קוסם = magician magic
תיאטרון הצגה = theatre
סרט = movie film
מצלמה = camera
מסע טיול = travel adventure map
הרפתקה = adventure map
מפה = map
אוהל קמפינג = tent camping
אוניברסיטה = school
גוף = body
יד ידיים = hand
רגל רגליים = foot
עין עיניים = eye
אף = nose
אוזן = ear
שן שיניים = tooth teeth
בטן פופיק = belly
שמיים שמים רקיע = sky cloud
שיר-ערש שירי-ערש = lullaby moon sleep star
פרס פרסים זכייה גביע = prize trophy award
אלפקה לאמה = alpaca llama
יולנדה = cat
מקל = stick
גשר = bridge
עיר = city
כפר = village house
שוק = market
חנות = shop
מסעדה = restaurant food
ספרייה = library book
מוזיאון = museum
אדום = red
כחול = blue
צהוב = yellow
ירוק = green
`;

export type ConceptMap = { he: Map<string, string[]>; en: Set<string> };

const PREFIXES = "הובלמשכ";
const SUFFIXES = ["ים", "ות", "ה", "ת", "י", "ון", "ונת", "יות", "ית", "ך", "נו", "כם"];

function build(): ConceptMap {
  const he = new Map<string, string[]>();
  const en = new Set<string>();
  for (const line of RAW.trim().split("\n")) {
    const [l, r] = line.split("=");
    if (!r) continue;
    const concepts = r.trim().split(/\s+/);
    concepts.forEach((c) => en.add(c));
    for (const w of l.trim().split(/\s+/)) {
      const key = w.replace(/-/g, " ");
      he.set(key, [...new Set([...(he.get(key) || []), ...concepts])]);
    }
  }
  return { he, en };
}
const MAP = build();

function heVariants(t: string): string[] {
  const out = new Set<string>([t]);
  const bases = [t];
  if (t.length > 2 && PREFIXES.includes(t[0])) bases.push(t.slice(1));
  if (t.length > 3 && PREFIXES.includes(t[0]) && PREFIXES.includes(t[1])) bases.push(t.slice(2));
  for (const b of bases) {
    out.add(b);
    for (const s of SUFFIXES) if (b.length > s.length + 1 && b.endsWith(s)) out.add(b.slice(0, -s.length));
  }
  return [...out];
}

/** Words of a title → weighted English concepts. Two-word Hebrew phrases (e.g. "יום הולדת") count too. */
export function conceptsOf(text: string): Map<string, number> {
  const out = new Map<string, number>();
  let pos = 1; // earlier words usually name the subject, so they count a bit more
  const add = (c: string, w: number) => out.set(c, Math.max(out.get(c) || 0, w * pos));
  const tokens = text.toLowerCase().replace(/[׳'"״]/g, "'").split(/[^\p{L}\p{N}']+/u).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    pos = Math.max(0.6, 1 - i * 0.12);
    if (/^[a-z]/.test(t)) {
      const s = t.replace(/(ies)$/, "y").replace(/(es|s)$/, "");
      add(t, 3); if (s.length > 2) add(s, 3);
      continue;
    }
    if (i + 1 < tokens.length) {
      let phrase = false;
      for (const a of heVariants(t)) {
        const hit = MAP.he.get(`${a} ${tokens[i + 1]}`);
        if (hit && !phrase) { hit.forEach((c, k) => add(c, Math.max(2.5, 4 - k * 0.5))); phrase = true; } // "שיר ערש" is a lullaby, not just a song
      }
      if (phrase) { i++; continue; }
    }
    let found = false;
    for (const v of heVariants(t)) {
      const hit = MAP.he.get(v);
      if (hit) { hit.forEach((c, k) => add(c, k === 0 ? 3 : 2)); found = true; break; }
    }
    if (!found && t.length >= 4) {
      // a longer word that starts with a known word (e.g. "פרפרון" → "פרפר")
      for (const [w, cs] of MAP.he) if (w.length >= 3 && !w.includes(" ") && t.startsWith(w) && t.length <= w.length + 3) { cs.forEach((c, k) => add(c, k === 0 ? 2 : 1)); break; }
    }
  }
  return out;
}

/** Concepts that describe a whole card (title/podcast name) — used as a gentle fallback. */
export function themeConcepts(text: string): string[] {
  const c = [...conceptsOf(text).keys()];
  if (/לילה|שינה|ערש|נומי|night|sleep|bedtime|lullaby/i.test(text)) c.push("moon", "star", "sleep", "night", "cloud", "bed");
  if (/בוקר|שבת|morning/i.test(text)) c.push("sun", "breakfast", "music");
  if (/סיפור|סיפורים|story|stories|book|ספר/i.test(text)) c.push("book", "story", "star", "castle", "magic");
  if (/שיר|שירים|מוזיקה|song|music|רדיו/i.test(text)) c.push("music", "note", "guitar", "drum", "radio");
  if (/חיות|חווה|animal|farm|zoo/i.test(text)) c.push("animal", "farm", "dog", "cat", "cow");
  if (!c.length) c.push("star", "music", "book", "heart", "sun", "moon");
  return [...new Set(c)];
}
