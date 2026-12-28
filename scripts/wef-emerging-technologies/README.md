# wef-emerging-technologies

`build.py` writes `data/raw/wef-emerging-technologies/<year>.json` and checks every label and quote against the source text. It needs `pdftotext` (poppler).

Run from the repo root: `python3 -I scripts/wef-emerging-technologies/build.py <download-dir>`.

Put the inputs in `<download-dir>/raw/` with `curl -sL -A "Mozilla/5.0" -o <name> <url>`. The names and URLs are in `EDITIONS` in `build.py`:

- 2015 to 2025: the report PDFs, saved under the name in their URL (2018 is saved as `r18.pdf`).
- 2012, 2013, 2014, 2026: Wayback snapshots, saved as `w2012.html`, `w2013.html`, `w2014.html`, `x2.html`. Use the `id_` form of the snapshot URL (`/web/<timestamp>id_/<url>`); `x2.html` may arrive gzipped, which the script handles.
