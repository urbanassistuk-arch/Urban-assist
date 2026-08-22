# Video loops

Ambient, muted, looping clips for the hero slots on category, subcategory and
service pages. The slots are video-ready **today**: drop the poster still and
it renders as a designed still; drop the mp4 too and it plays automatically.
No code changes, ever.

No `pnpm sync:images` needed — loops stay customer-app-only.

## Expected files

| # | Filename | Spec |
|---:|---|---|
| 1 | `cleaning-loop-poster.webp` | 1280×720, ≤ 50 KB, frame 0 of the **final** encode |
| 2 | `cleaning-loop.mp4` | H.264, **exactly 1280×720**, 10–20 s, ≤ 2 MB, **no audio track**, faststart, seamless loop |
| 3 | `plumbing-loop-poster.webp` | as above |
| 4 | `plumbing-loop.mp4` | as above |
| 5 | `electrical-loop-poster.webp` | as above |
| 6 | `electrical-loop.mp4` | as above |

Priority order: `cleaning`, `plumbing`, `electrical` first (highest-traffic
categories). Additional categories can be added any time — name them
`<slug>-loop-poster.webp` / `<slug>-loop.mp4` and they light up the same
slots.

Content: slow, calm motion — wiping a surface, water filling, brush strokes.
No fast cuts, no camera shake (it loops next to text people are reading).
No audio track at all — the element is permanently muted, so strip it (`-an`).

> ⚠️ 2026-08-22 audit: the three mp4s in this folder do **not** meet the spec —
> all are 1920×1080 with an audio track and no faststart, at 2.9 / 9.1 / 9.2 MB
> against the 2 MB budget, and `cleaning-loop.mp4` is 3.5 s. They need a
> re-encode, not a re-shoot. See Priority 0 in
> `docs/urban-assist-asset-checklist.md`.

Reference encode (drops audio, hits the size, enables faststart):

```
ffmpeg -i <slug>-loop-src.mp4 -an -vf scale=1280:720 -c:v libx264 -crf 26 -preset slow -pix_fmt yuv420p -movflags +faststart <slug>-loop.mp4
```

Then export the poster from frame 0 of that output.

Full spec: `docs/design-asset-guide.md` §3d.
