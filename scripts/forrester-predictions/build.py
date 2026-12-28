#!/usr/bin/env python3
"""Build data/raw/forrester-predictions/<year>.json.
Usage (from the repo root): python3 -I scripts/forrester-predictions/build.py <download-dir>
Each quote is cut from the fetched page text, so it is verbatim by construction."""
import json, re, sys, html, pathlib, subprocess

F = "https://www.forrester.com/"
N = F + "press-newsroom/"
B = F + "blogs/"
IA = "https://web.archive.org/web/"
URLS = {
 "c2015": IA+"20221005122340id_/"+B+"14-11-10-cios_will_lead_the_digital_change_or_be_usurped_in_2015/",
 "c2016": IA+"20221006172549id_/"+B+"15-11-11-predictions_2016_welcome_to_the_digital_savvy_customer_obsessed_cio/",
 "y2017": IA+"20220927072117id_/"+B+"16-10-27-predictions_2017_the_year_of_action/",
 "c2017": IA+"20221004235746id_/"+B+"16-10-31-2017_cio_predictions_cios_push_for_speed_amid_volatility/",
 "pr2018": IA+"20221005191513id_/"+N+"forresters-2018-technology-predictions/",
 "c2018": B+"predictions-2018-cios-will-lead-organizations-to-say-farewell-to-the-chief-digital-officer/",
 "a2018": B+"predictions-2018-ai-hard-fact-treat-it-like-a-plug-and-play-panacea-and-fail/",
 "w2019": "https://www.prnewswire.com/news-releases/forrester-releases-2019-predictions-300747808.html",
 "c2019": B+"predictions-2019-cios-dont-put-the-cart-before-the-horse/",
 "a2019": B+"predictions-2019-ai-artificial-intelligence/",
 "pr2020": N+"forrester-releases-2020-predictions/",
 "c2020": B+"predictions-2020-cio/",
 "a2020": B+"predictions-2020-ai/",
 "pr2021": N+"forrester-predictions-2021-digitally-advanced-firms-will-have-a-sustained-advantage-over-their-competitors/",
 "c2021": B+"predictions-2021-winning-cios-get-future-fit/",
 "a2021": B+"predictions-2021-the-time-is-now-for-ai-to-shine/",
 "pr2022": N+"forresters-north-america-predictions-2022-the-30-of-companies-that-insist-on-a-fully-in-office-model-will-find-that-their-employees-simply-wont-accept-it/",
 "c2022": B+"predictions-2022-leading-tech-execs-will-shift-from-short-term-problem-solving-to-long-term-innovation/",
 "a2022": B+"predictions-for-2022-successfully-riding-the-next-wave-of-ai/",
 "c2023": B+"predictions-2023-tech-leaders/",
 "a2023": B+"predictions-2023-ai/",
 "pr2024": N+"forrester-predictions-2024/",
 "c2024": B+"predictions-2024-tech-leadership/",
 "a2024": B+"predictions-2024-artificial-intelligence/",
 "pr2025": N+"forrester-predictions-2025-tech-security/",
 "c2025": B+"predictions-2025-tech-leadership/",
 "a2025": B+"predictions-2025-artificial-intelligence/",
 "pr2026": N+"forrester-tech-security-2026-predictions/",
 "c2026": B+"predictions-2026-tech-leadership/",
 "a2026": B+"predictions-2026-ai-moves-from-hype-to-hard-hat-work/",
 "pr2027": N+"forresters-2027-technology-and-security-predictions-ai-will-account-for-20-of-all-business-technology-spend/",
 "c2027": B+"predictions-2027-the-seat-at-the-table-comes-with-a-few-surprises/",
 "a2027": B+"predictions-2027-disruption-unleashed/",
}

def text(h):
    h = re.sub(r'(?is)<(script|style|nav|header|footer|svg)\b.*?</\1>', ' ', h)
    h = re.sub(r'(?i)</(p|div|li|h\d|tr)>|<br[^>]*>', '\n', h)
    h = html.unescape(re.sub(r'<[^>]+>', '', h))
    return re.sub(r'\n\s*\n+', '\n', re.sub(r'[ \t\xa0\u200b\u202f\u2009]+', ' ', h))

DL = pathlib.Path(sys.argv[1])
CACHE = {}
def page(k):
    if k not in CACHE:
        p = DL / (k + ".html")
        if not p.exists():
            p.write_bytes(subprocess.run(["curl","-sL","-m","120","-A","Mozilla/5.0",URLS[k]],capture_output=True,check=True).stdout)
        CACHE[k] = text(p.read_text(errors="replace"))
    return CACHE[k]

def quote(k, start, n):
    t = page(k)
    i = t.find(start)
    if i < 0: raise SystemExit(f"NOT FOUND {k}: {start}")
    rest = t[i:].split("\n")[0]
    s = re.split(r'(?<=[.!?])(?:\s+|(?=[A-Z]))', rest)
    q = " ".join(s[:n]).strip()
    if q not in re.sub(r' +', ' ', t) and q not in t:
        q = rest[:len(q)].strip()
    assert q in t, (k, q)
    if len(q) > 400: raise SystemExit(f"TOO LONG {k} {len(q)}: {q}")
    return q

def E(k, start, subject, n=1, ty=None, timing=None, metric=None, value=None, unit=None, conf="high", note=None):
    return dict(k=k, start=start, n=n, subject=subject, ty=ty, timing=timing, metric=metric, value=value, unit=unit, conf=conf, note=note)

exec((pathlib.Path(__file__).parent / "editions.py").read_text())

OUT = pathlib.Path("data/raw/forrester-predictions")
for year, ed in sorted(EDITIONS.items()):
    entries, used = [], []
    for r, e in enumerate(ed["entries"], 1):
        k = e["k"]
        if k not in used: used.append(k)
        entries.append(dict(rank=r, quote=quote(k, e["start"], e["n"]), subject=e["subject"],
            target_year=e["ty"] or year, timing=e["timing"] or f"in {year}", metric=e["metric"],
            value=e["value"], unit=e["unit"], source_url=URLS[k], confidence=e["conf"], note=e["note"]))
    doc = dict(edition=str(year), published=ed["published"], status=ed["status"], publisher="Forrester",
        series="Predictions", stated_count=None, found_count=len(entries),
        sources=[URLS[k] for k in used], entries=entries)
    (OUT / f"{year}.json").write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n")
    print(year, len(entries), ed["status"])
