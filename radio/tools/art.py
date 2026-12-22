"""Copies the site's own pixel art (studio/) into art.js for the radio pages, so all of Myostudio looks the same.
Run after the site's icons change:  python radio/tools/art.py"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
# 12x12 button icons (components/Ico.tsx) and 16x16 card icons (lib/icon-grids.ts, named with a leading _)
SMALL = "check trash play stop pencil heart star sparkle key bell link mic books refresh share folder sliders chat broom gear hand bulb calendar hourglass user book note moon headphones warn gift wave eyes party cloud bug house up".split()
BIG = "star rainbow rabbit balloon moon frog heart notes butterfly icecream sun duck radio".split()


def runs(rows, key):
    out = {}
    for y, row in enumerate(rows):
        for m in re.finditer(r"(.)\1*", row):
            if m[1] != ".":
                x, w = m.start(), len(m[0])
                out.setdefault(key(m[1]), []).append(f"M{x} {y}h{w}v1h-{w}z")
    return [[c, "".join(d)] for c, d in out.items()]


def main():
    ico = json.loads(re.search(r"^const ICONS[^=]*= (\{.*\});?$", (ROOT / "studio/components/Ico.tsx").read_text("utf-8"), re.M)[1])
    pal = {k: "#%02x%02x%02x" % tuple(map(int, v.split(","))) for k, v in re.findall(r"(\w): \[(\d+, \d+, \d+)\]", (ROOT / "studio/lib/art.ts").read_text("utf-8").split("PALETTE", 1)[1].split("};", 1)[0])}
    grids = dict(l.split(":", 1) for l in (ROOT / "studio/lib/icon-grids.ts").read_text("utf-8").splitlines() if re.match(r"^[\w-]+:[.\w|]+$", l))
    art = {n: ico[n] for n in SMALL} | {"_" + n: runs(grids[n].split("|"), pal.get) for n in BIG}
    js = ("// Made by radio/tools/art.py from the site's icons. Do not edit by hand.\n"
          f"const ART={json.dumps(art, separators=(',', ':'))};\n"
          "function ico(n,size){const s=document.createElementNS('http://www.w3.org/2000/svg','svg'),v=n[0]==='_'?16:12;s.setAttribute('viewBox',`0 0 ${v} ${v}`);s.setAttribute('class','pxi');"
          "s.setAttribute('shape-rendering','crispEdges');s.setAttribute('aria-hidden','true');s.style.width=s.style.height=size||'1.25em';"
          "for(const[f,d]of ART[n]||[]){const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('fill',f);p.setAttribute('d',d);s.append(p)}return s}\n"
          "// <i data-ico=\"moon\"></i> in the HTML becomes the icon\n"
          "document.querySelectorAll('[data-ico]').forEach(e=>e.replaceWith(ico(e.dataset.ico,e.dataset.size)));\n"
          "function doodles(){const box=document.createElement('div');box.className='doodles';[['_star','6%','left','3%',44,-12],['_rainbow','14%','right','4%',64,8,1],['_rabbit','30%','left','1.5%',56,6,1],['_balloon','40%','right','2%',52,-6],"
          "['_moon','55%','left','3%',50,-4,1],['_frog','66%','right','3%',58,10,1],['_heart','78%','left','2.5%',40,14],['_notes','86%','right','4%',46,-10]].forEach(([n,t,side,off,z,r,tile],i)=>{"
          "const d=document.createElement('span');d.className='doodle'+(tile?' tile':'');d.style.cssText=`top:${t};${side}:${off};width:${z}px;height:${z}px;--r:${r}deg;animation-delay:${i*.7}s`;d.append(ico(n,tile?'72%':'100%'));box.append(d)});document.body.prepend(box)}\n")
    for f in ("radio/admin/static/art.js", "radio/vps/www/art.js"):
        (ROOT / f).write_text(js, "utf-8")
    print(len(js), "bytes")


main()
