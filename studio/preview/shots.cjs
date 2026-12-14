const { chromium } = require("playwright");
const [, , base, key, phase, secret] = process.argv;
(async () => {
  const { SignJWT } = await import("jose");
  const tok = async (sub) => new SignJWT({ sub }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1d").sign(new TextEncoder().encode(secret));
  const b = await chromium.launch();
  const shot = async (name, path, user) => {
    const ctx = await b.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, locale: "he-IL" });
    if (user) await ctx.addCookies([{ name: process.env.COOKIE || "session", value: await tok(user), url: base }]);
    const p = await ctx.newPage();
    const r = await p.goto(base + path, { waitUntil: "networkidle", timeout: 120000 });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `/tmp/out/${phase}-${name}.png`, fullPage: true });
    console.log(name, r.status());
    await ctx.close();
  };
  const pv = key ? `?preview=${key}` : "";
  if (phase === "draft") {
    await shot("page-preview", `/podcasts/yaldei-teva${pv}`);
    await shot("card-preview", `/c/l_yaldei_teva${pv}`);
    await shot("page-nokey", `/podcasts/yaldei-teva`);
    await shot("library-now", `/library`, "u_fam");
  } else {
    await shot("page-live", `/podcasts/yaldei-teva`);
    await shot("library-live", `/library`, "u_fam");
    await shot("home-live", `/home`, "u_fam");
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
