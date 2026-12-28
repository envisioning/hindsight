# Forrester Predictions capture

`build.py` writes `data/raw/forrester-predictions/<year>.json`. `editions.py` holds the chosen predictions (start words, sentence count, fields).

Run from the repo root, with a download directory outside the repo:

    python3 -I scripts/forrester-predictions/build.py <download-dir>

The script reads `<download-dir>/<key>.html` and downloads a page only when the file is missing. The input URLs are the `URLS` table at the top of `build.py`. `INDEX.md` and `PROGRESS.md` are written by hand, not by this script.
