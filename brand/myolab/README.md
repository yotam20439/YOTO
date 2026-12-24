# Myolab logo (for the move to myolab.co.il)

Drawn 24 Dec 2026. **Not on the site yet**: Yotam's rule is that the new logo goes on the site only after the domain myolab.co.il is registered. Nothing in this folder is deployed (Railway builds only `studio/` and `radio/admin/`).

- `myolab-icon.svg`, `myolab-icon-maskable.svg`: the icon as crisp pixel SVG (24×24 art in a pink frame and dark tile).
- `myolab-logo.png`, `myolab-logo-on-dark.png`: icon + "Myolab" pixel wordmark.
- `icon-512.png`, `icon-192.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `favicon-32.png`: app and browser icons, ready to replace `studio/public/` ones.
- `instagram-profile-1080.png`: profile picture, safe for Instagram's circle crop.
- `flask-animated.gif`: how the animated logo moves.
- `preview.png`: every version side by side.
- `draw.py`: draws all the PNG/SVG files (`python3 draw.py`, needs Pillow). The art is an ASCII grid: W glass, h shine, P/Y/B/G/V liquid stripes, o bubbles, N note, 1–5 sparks.

The animated logo is code, already in the site but unused: `studio/components/Flask.tsx` and the "animated flask" styles in `studio/app/globals.css`. How it was wired into the loader and the radio: commit f884e41. Plan and checklist: project doc `claude/myolab-migration.md`.
