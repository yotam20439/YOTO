# המקודד: מנגן את לוח השידורים שהפאנל כתב, ומשדר זרם MP3 אחד ל-Icecast.
settings.log.stdout := true
settings.log.file := false
settings.harbor.bind_addrs := ["0.0.0.0"]

media = environment.get(default="/media", "MEDIA_DIR")
plan_file = media ^ "/plan/plan.txt"
control_token = environment.get(default="", "CONTROL_TOKEN")

last_at = ref(time() - 30.)     # זמן ההתחלה המתוכנן של הקטע האחרון שנשלח
free_at = ref(0.)               # מתי הקטע שנשלח אמור להסתיים

# שורה בלוח: זמן, משך, עוצמה, קובץ, כותרת, אמן, מזהה, סוג, תחילת בלוק
def next_item() =
  now = time()
  start = if free_at() > now then free_at() else now end
  lines = if file.exists(plan_file) then string.split(separator="\n", file.contents(plan_file)) else [] end
  def field(line, n) = list.nth(default="", string.split(separator="\t", line), n) end
  def at(line) = float_of_string(default=0., field(line, 0)) end
  # קטע שאיחר ביותר מארבע דקות נזנח, כדי לחזור לזמן האמיתי
  def ok(line) =
    t = at(line)
    t > last_at() and t > start - 240. and file.exists("#{media}/#{field(line, 3)}")
  end
  line = list.find(default="", ok, lines)
  # אחרי דילוג או מחיקה ממשיכים מיד לקטע הבא. רק תחילת בלוק ("בוקר טוב") מחכה לשעה שלה.
  opens_block = float_of_string(default=0., field(line, 8)) > 0.
  early = if opens_block then 5. else 420. end
  if line == "" or at(line) > start + early then
    null()                      # אין כלום לעכשיו: מנגנים מתיקיית הגיבוי
  else
    last_at := at(line)
    free_at := start + float_of_string(default=0., field(line, 1))
    request.create("annotate:title=\"#{field(line, 4)}\",artist=\"#{field(line, 5)}\",liq_amplify=\"#{field(line, 2)} dB\":#{media}/#{field(line, 3)}")
  end
end

program = request.dynamic(id="program", retry_delay={2.}, next_item)

# גיבוי: אם אין לוח (פאנל למטה יותר משבוע, קבצים חסרים), תיקיות היום והלילה
day = playlist(id="day", mode="randomize", reload_mode="seconds", reload=600, "#{media}/day")
night = playlist(id="night", mode="randomize", reload_mode="seconds", reload=600, prefix="annotate:liq_amplify=\"-9 dB\":", "#{media}/night")
backup = switch(track_sensitive=false, [({6h30-18h30}, day), ({true}, night)])

radio = fallback(track_sensitive=false, [program, backup])
radio = amplify(1., override="liq_amplify", radio)
radio = mksafe(radio)

# דילוג מהפאנל. Caddy מעביר לכאן רק את הנתיב הזה, והאסימון נבדק כאן.
def skip(req, res) =
  if control_token != "" and list.assoc(default="", "x-radio-token", req.headers) == control_token then
    free_at := 0.
    # to=שעה: קופצים לקטע הזה בלוח, ומוותרים על הקטע הבא שכבר הוכן מראש
    target = float_of_string(default=0., list.assoc(default="", "to", req.query))
    if target > 0. then
      last_at := target - 0.5
      program.set_queue([])
    end
    radio.skip()
    res.data("ok")
  else
    res.status_code(403)
    res.data("forbidden")
  end
end
harbor.http.register(port=8005, method="POST", "/control/skip", skip)

output.icecast(
  %mp3(bitrate=128, samplerate=44100, stereo=true),
  id="kids_mp3", host=environment.get(default="icecast", "ICECAST_HOST"), port=8000,
  password=environment.get("ICECAST_SOURCE_PASSWORD"), mount="/kids.mp3",
  name=environment.get(default="Myostudio Kids Radio", "STATION_NAME"),
  description="Hebrew kids radio", genre="Kids", encoding="UTF-8", radio)
