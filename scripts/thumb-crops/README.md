# Hub thumbnails (Dec 2026)

`public/thumbs/<slug>.webp` — 900×600 card thumbnails for the hub redesign (Direction C).

- `thumbnail-index.json`: every hub card → its old image (`file`), new image (`slug`), and audit verdict.
- `recrop-boxes.json`: crop boxes (fractions of the old `public/` image: x0, y0, x1, y1[, anchorX, anchorY] or `"pad"`) for re-cropped images. Earth & Space 1200×755 screenshots without an entry use [0, 0.055, 0.74, 0.885].
- `capture-boxes.json`: crop boxes for fresh captures from `.github/workflows/capture-thumbs.yml` (raw JPEGs in `thumb-captures/`).
- `crop.py`: the crop/fit code (shrinks the box to 3:2 inside it, or pads with the edge colour).
- `vocab.webp` is a drawn flashcard graphic, not a screenshot.
