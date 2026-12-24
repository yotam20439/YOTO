from PIL import Image, ImageDraw
# 24x24 icon art. . = tile, W = glass outline, h = glass shine, P Y B G V = liquid stripes, o = bubble, N = note
ART = """
........................
................NN......
................NNN.....
................N.NN....
.........5......N..N....
..............NNN.......
......o......NNNN..3....
..............NN....o...
.........WWWWWW.........
.....4....W..W..........
.......1..Wh.W....o.....
..........Wh.W...2......
..........Wh.W..........
.........W.h..W.........
........W.h..3.W..2.....
.......W.h...4..W.......
......WPPPoPPPPPPW......
.....WPPPPPPPPoPPPW.....
....WYYoYYYYYYYYYYYW....
....WBBBBBBBoBBBBBBW....
....WGGGGGGGGGGGGoGW....
....WVVVVVVVVVVVVVVW....
.....WWWWWWWWWWWWWW.....
........................
"""
PAL = {"1": "#ff5c8a", "2": "#fadc3c", "3": "#5abef0", "4": "#6ec846", "5": "#965ac8", "W": "#f4efe6", "h": "#8f88b5", "P": "#ff5c8a", "Y": "#fadc3c", "B": "#5abef0", "G": "#6ec846", "V": "#965ac8", "o": "#ffffff", "N": "#fadc3c"}
rows = [r for r in ART.strip("\n").split("\n")]

assert all(len(r) == 24 for r in rows), [len(r) for r in rows]
TILE, FRAME = "#1d1830", "#ff5c8a"

def icon(size, maskable=False):
    s = size
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if maskable:
        d.rectangle([0, 0, s, s], fill=FRAME); inner = int(s * .16)
    else:
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * .22), fill=FRAME); inner = int(s * .09)
    d.rounded_rectangle([inner, inner, s - 1 - inner, s - 1 - inner], radius=int(s * .16), fill=TILE)
    area = s - 2 * inner; px = area / 26; off = inner + px  # 24 art pixels with a 1px margin
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c in PAL:
                d.rectangle([round(off + x * px), round(off + y * px), round(off + (x + 1) * px) - 1, round(off + (y + 1) * px) - 1], fill=PAL[c])
    return im

def svg_icon(maskable=False):
    out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26" shape-rendering="crispEdges">']
    out.append(f'<rect width="26" height="26" fill="{FRAME}"/>' if maskable else f'<rect width="26" height="26" rx="5.7" fill="{FRAME}"/>')
    out.append(f'<rect x="1.6" y="1.6" width="22.8" height="22.8" rx="3.8" fill="{TILE}"/>')
    for y, r in enumerate(rows):
        x = 0
        while x < 24:
            c = r[x]
            if c in PAL:
                e = x
                while e + 1 < 24 and r[e + 1] == c: e += 1
                out.append(f'<rect x="{x+1}" y="{y+1}" width="{e-x+1}" height="1" fill="{PAL[c]}"/>'); x = e + 1
            else: x += 1
    out.append("</svg>"); return "\n".join(out)

# 5x7 pixel letters (y has a descender row)
FONT = {
"M": ["XX...XX","XXX.XXX","XXXXXXX","XX.X.XX","XX...XX","XX...XX","XX...XX","......."],
"y": [".......",".......","XX...XX","XX...XX","XX...XX",".XXXXXX",".....XX","XXXXXX."],
"o": [".......",".......",".XXXXX.","XX...XX","XX...XX","XX...XX",".XXXXX.","......."],
"l": ["XXX.","XXX.",".XX.",".XX.",".XX.",".XX.","XXXX","...."],
"a": [".......",".......",".XXXXX.",".....XX",".XXXXXX","XX...XX",".XXXXXX","......."],
"b": ["XX.....","XX.....","XXXXXX.","XX...XX","XX...XX","XX...XX","XXXXXX.","......."],
}
def word(text, cols, scale):
    widths = [len(FONT[ch][0]) for ch in text]
    w = sum(widths) + len(text) - 1
    im = Image.new("RGBA", (w * scale, 8 * scale), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    x0 = 0
    for i, ch in enumerate(text):
        for y, r in enumerate(FONT[ch]):
            for x, c in enumerate(r):
                if c == "X":
                    X = (x0 + x) * scale; Y = y * scale
                    d.rectangle([X, Y, X + scale - 1, Y + scale - 1], fill=cols[i])
        x0 += widths[i] + 1
    return im

def lockup(h, bg=None, dark="#1d1830"):
    ic = icon(h)
    sc = max(1, round(h * 0.62 / 7))
    wm = word("Myolab", [dark] * 3 + ["#ff5c8a"] * 3, sc)
    gap = int(h * .22)
    W = h + gap + wm.width + int(h * .1)
    im = Image.new("RGBA", (W, h), bg or (0, 0, 0, 0))
    im.alpha_composite(ic, (0, 0))
    im.alpha_composite(wm, (h + gap, (h - 7 * sc) // 2))
    return im

icon(512).save("icon-512.png"); icon(192).save("icon-192.png"); icon(180).save("apple-touch-icon.png"); icon(32).save("favicon-32.png")
icon(512, True).save("icon-maskable-512.png")
open("myolab-icon.svg", "w").write(svg_icon()); open("myolab-icon-maskable.svg", "w").write(svg_icon(True))
lockup(160).save("myolab-logo.png"); lockup(160, None, "#ffffff").save("myolab-logo-on-dark.png")
# preview sheet
sheet = Image.new("RGB", (1400, 760), "#fdf6e9"); d = ImageDraw.Draw(sheet)
sheet.paste(icon(300), (40, 40), icon(300))
lk = lockup(140); sheet.paste(lk, (400, 60), lk)
dk = Image.new("RGB", (960, 200), "#1d1830"); l2 = lockup(110, None, "#ffffff"); dk.paste(l2, (40, 45), l2); sheet.paste(dk, (400, 230))
for i, s in enumerate([120, 64, 32]):
    ic = icon(s); sheet.paste(ic, (40 + i * 150, 420), ic)
# in context: the header at phone size
hdr = Image.new("RGB", (600, 120), "#fffdf5"); hl = lockup(56); hdr.paste(hl, (20, 32), hl); sheet.paste(hdr, (400, 470))
m = icon(220, True); sheet.paste(m, (1120, 470), m)
sheet.save("preview.png")
print("ok", lk.size)


def instagram(size=1080):
    """Profile picture: Instagram crops it to a circle, so the flask sits well inside it."""
    im = Image.new("RGBA", (size, size), FRAME); d = ImageDraw.Draw(im)
    pad = int(size * .06)
    d.ellipse([pad, pad, size - 1 - pad, size - 1 - pad], fill=TILE)
    art = int(size * .62); px = art / 24; off = (size - art) / 2
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c in PAL:
                d.rectangle([round(off + x * px), round(off + y * px), round(off + (x + 1) * px) - 1, round(off + (y + 1) * px) - 1], fill=PAL[c])
    return im.convert("RGB")

ig = instagram(); ig.save("instagram-profile-1080.png")
# how it looks once Instagram rounds it, small
m = Image.new("L", (1080, 1080), 0); ImageDraw.Draw(m).ellipse([0, 0, 1079, 1079], fill=255)
cut = Image.new("RGBA", (1080, 1080), (0, 0, 0, 0)); cut.paste(ig, (0, 0), m)
pv = Image.new("RGB", (760, 300), "#ffffff"); pv.paste(cut.resize((260, 260)), (20, 20), cut.resize((260, 260))); pv.paste(cut.resize((110, 110)), (320, 95), cut.resize((110, 110))); pv.paste(cut.resize((56, 56)), (470, 122), cut.resize((56, 56)))
pv.save("instagram-preview.png")
