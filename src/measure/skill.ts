/**
 * measure:skill: numeric forecasts against two naive baselines (D73) and accuracy by horizon (D74).
 * Deterministic: the same inputs give byte-identical files. No judgment is made here.
 *
 * Reads data/graded/numeric/*.json, data/normalized/claims/*.json and data/raw/<source>/final-d20.json.
 * Writes data/measures/skill/baseline.json (BaselineRow), horizon.json (HorizonRow) and README.md.
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { BaselineRow, HorizonRow, type Claim, type NumericGrade, type NumericHorizon, type SourceEdition } from "../schema.ts";
import { OUT as NORMALIZED, RAW, REPO, readJson, writeJson, writeText } from "../normalize/lib.ts";

const GRADED = join(REPO, "data", "graded", "numeric");
const OUT = join(REPO, "data", "measures", "skill");
const MIN_N = 20; // D11
const MIN_YEARS = 8; // D73
const DRAWS = 2000;
const EPS = 1e-9;
const SHOCK_YEARS = new Set([2008, 2009, 2020, 2021]);
const HORIZONS: NumericHorizon[] = ["current_year", "next_year", "2_years", "3_to_5_years", "6_to_10_years", "over_10_years"];

const round = (x: number, d = 4): number => Math.round(x * 10 ** d) / 10 ** d;
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
const horizonOf = (h: number): NumericHorizon =>
  h <= 0 ? "current_year" : h === 1 ? "next_year" : h === 2 ? "2_years" : h <= 5 ? "3_to_5_years" : h <= 10 ? "6_to_10_years" : "over_10_years";

function wilson(h: number, n: number): [number, number] {
  const z = 1.959964;
  const p = h / n;
  const den = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / den;
  const w = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
  return [round(Math.max(0, c - w)), round(Math.min(1, c + w))];
}

/** Fixed-seed generator (mulberry32), seeded from a label so each figure is reproducible on its own. */
function rng(label: string): () => number {
  let a = 0x811c9dc5;
  for (const ch of label) a = Math.imul(a ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 95% percentile interval of a statistic of summed columns, resampling whole target years. */
function yearBootstrap(label: string, perYear: number[][], stat: (sums: number[]) => number): [number, number] {
  const next = rng(label);
  const width = perYear[0]?.length ?? 0;
  const xs: number[] = [];
  for (let d = 0; d < DRAWS; d++) {
    const sums = new Array<number>(width).fill(0);
    for (let i = 0; i < perYear.length; i++) {
      const row = perYear[Math.floor(next() * perYear.length)] as number[];
      for (let k = 0; k < width; k++) sums[k] = (sums[k] as number) + (row[k] as number);
    }
    const v = stat(sums);
    if (Number.isFinite(v)) xs.push(v);
  }
  xs.sort((a, b) => a - b);
  return [round(xs[Math.floor(xs.length * 0.025)] as number), round(xs[Math.ceil(xs.length * 0.975) - 1] as number)];
}

function byYear<T>(rows: T[], year: (r: T) => number, cols: (r: T) => number[]): number[][] {
  const m = new Map<number, number[]>();
  for (const r of rows) {
    const c = cols(r);
    const s = m.get(year(r));
    if (s) c.forEach((x, i) => (s[i] = (s[i] as number) + x));
    else m.set(year(r), [...c]);
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
}

// ---------------------------------------------------------------- baselines (D73)

type Graded = NumericGrade & { forecast: number; actual: number; error: number; target_year: number; horizon_years: number };
type Pair = { row: Graded; base: number; baseErr: number; baseHit: boolean };

const isGraded = (g: NumericGrade): g is Graded => g.status === "graded" && g.target_year !== null && g.horizon_years !== null;
const isAverage = (g: NumericGrade): boolean => /-year average$/.test(g.family);
const seriesKey = (g: NumericGrade): string => [g.source_id, g.subject_id, g.family, g.unit, g.actual_vintage].join("|");

function errorOf(rule: NumericGrade["rule"], value: number, actual: number): number {
  return rule === "D16" ? ((value - actual) / Math.abs(actual)) * 100 : value - actual;
}
const isHit = (rule: NumericGrade["rule"], err: number): boolean => Math.abs(err) <= (rule === "D16" ? 10 : 0.5) + EPS;

function pairsFor(rows: Graded[], baseline: BaselineRow["baseline"]): Pair[] {
  const series = new Map<string, Map<number, number>>();
  for (const r of rows) {
    const s = series.get(seriesKey(r)) ?? new Map<number, number>();
    const seen = s.get(r.target_year);
    if (seen !== undefined && Math.abs(seen - r.actual) > 1e-6) throw new Error(`${r.claim_id}: two actuals for ${seriesKey(r)} ${r.target_year}`);
    s.set(r.target_year, r.actual);
    series.set(seriesKey(r), s);
  }
  const out: Pair[] = [];
  for (const r of rows) {
    const s = series.get(seriesKey(r)) as Map<number, number>;
    const last = Number(r.published.slice(0, 4)) - 1;
    const at = (y: number) => s.get(y);
    const lastValue = at(last);
    if (lastValue === undefined) continue;
    let base: number;
    if (baseline === "no_change") base = lastValue;
    else if (r.rule === "D16") {
      const start = at(last - 5);
      if (start === undefined) continue;
      base = lastValue + ((lastValue - start) / 5) * (r.target_year - last);
    } else {
      const window = [0, 1, 2, 3, 4].map((i) => at(last - i));
      if (window.some((x) => x === undefined)) continue;
      base = mean(window as number[]);
    }
    const baseErr = errorOf(r.rule, base, r.actual);
    if (!Number.isFinite(baseErr)) continue;
    out.push({ row: r, base, baseErr, baseHit: isHit(r.rule, baseErr) });
  }
  return out;
}

function baselineRow(key: Pick<BaselineRow, "source_id" | "baseline" | "years" | "horizon" | "family">, nGraded: number, pairs: Pair[]): BaselineRow {
  const n = pairs.length;
  const pub = pairs.filter((p) => p.row.verdict === "hit").length;
  const bas = pairs.filter((p) => p.baseHit).length;
  const years = new Set(pairs.map((p) => p.row.target_year)).size;
  const ok = n >= MIN_N && years >= MIN_YEARS;
  const oneRule = new Set(pairs.map((p) => p.row.rule)).size === 1;
  const cols = byYear(
    pairs,
    (p) => p.row.target_year,
    (p) => [1, p.row.verdict === "hit" ? 1 : 0, p.baseHit ? 1 : 0, Math.abs(p.row.error), Math.abs(p.baseErr)],
  );
  const label = Object.values(key).join("|");
  const diffCi = ok ? yearBootstrap(label, cols, (s) => ((s[1] as number) - (s[2] as number)) / (s[0] as number)) : null;
  const closer = pairs.reduce((t, p) => {
    const d = Math.abs(p.baseErr) - Math.abs(p.row.error);
    return t + (Math.abs(d) <= 1e-6 ? 0.5 : d > 0 ? 1 : 0);
  }, 0);
  const sum = (i: number) => cols.reduce((t, c) => t + (c[i] as number), 0);
  return BaselineRow.parse({
    ...key,
    n_graded: nGraded,
    n_pairs: n,
    target_years: years,
    publisher_hits: pub,
    baseline_hits: bas,
    publisher_hit_rate: ok ? round(pub / n) : null,
    baseline_hit_rate: ok ? round(bas / n) : null,
    hit_rate_difference: ok ? round((pub - bas) / n) : null,
    hit_rate_difference_ci95: diffCi,
    mae_ratio: ok && oneRule ? round(sum(3) / sum(4)) : null,
    mae_ratio_ci95: ok && oneRule ? yearBootstrap(`${label}|mae`, cols, (s) => (s[3] as number) / (s[4] as number)) : null,
    closer_share: ok ? round(closer / n) : null,
    reading: diffCi ? (diffCi[0] > 0 ? "better" : diffCi[1] < 0 ? "worse" : "no_clear_difference") : null,
  });
}

function baselines(source: string, rows: Graded[]): BaselineRow[] {
  const out: BaselineRow[] = [];
  const families = ["all", ...[...new Set(rows.map((r) => r.family))].sort()];
  for (const baseline of ["no_change", "recent_pattern"] as const) {
    const pairs = pairsFor(rows, baseline);
    for (const years of ["all", "calm"] as const)
      for (const family of families)
        for (const horizon of ["all", ...HORIZONS] as NumericHorizon[]) {
          const inGroup = (r: Graded) =>
            (family === "all" || r.family === family) && (horizon === "all" || horizonOf(r.horizon_years) === horizon) && (years === "all" || !SHOCK_YEARS.has(r.target_year));
          const graded = rows.filter(inGroup).length;
          if (graded === 0) continue;
          out.push(baselineRow({ source_id: source, baseline, years, horizon, family }, graded, pairs.filter((p) => inGroup(p.row))));
        }
  }
  return out;
}

// ---------------------------------------------------------------- horizon (D74)

function matched(source: string, rows: Graded[]): HorizonRow[] {
  type Cell = { year: number; hits: number; n: number };
  const cells = new Map<string, Map<NumericHorizon, Cell>>();
  for (const r of rows) {
    const k = [r.subject_id, r.family, r.unit, r.target_year].join("|");
    const m = cells.get(k) ?? new Map<NumericHorizon, Cell>();
    const h = horizonOf(r.horizon_years);
    const c = m.get(h) ?? { year: r.target_year, hits: 0, n: 0 };
    c.hits += r.verdict === "hit" ? 1 : 0;
    c.n++;
    m.set(h, c);
    cells.set(k, m);
  }
  return HORIZONS.slice(1).flatMap((horizon) => {
    // One value per target and horizon: the share of its editions at that horizon that hit.
    const shared = [...cells.values()].flatMap((m) => {
      const far = m.get(horizon);
      const near = m.get("current_year");
      return far && near ? [{ year: far.year, far: far.hits / far.n, near: near.hits / near.n }] : [];
    });
    if (shared.length === 0) return [];
    const years = new Set(shared.map((s) => s.year)).size;
    const ok = shared.length >= MIN_N && years >= MIN_YEARS;
    const cols = byYear(shared, (s) => s.year, (s) => [1, s.far, s.near]);
    const far = mean(shared.map((s) => s.far));
    const near = mean(shared.map((s) => s.near));
    const label = [source, "matched", horizon].join("|");
    return [
      HorizonRow.parse({
        source_id: source,
        kind: "matched",
        horizon,
        n: shared.length,
        target_years: years,
        hits: round(far * shared.length, 2),
        hit_rate: ok ? round(far) : null,
        hit_rate_ci95: ok ? yearBootstrap(`${label}|rate`, cols, (s) => (s[1] as number) / (s[0] as number)) : null,
        current_year_hit_rate: ok ? round(near) : null,
        difference: ok ? round(far - near) : null,
        difference_ci95: ok ? yearBootstrap(`${label}|diff`, cols, (s) => ((s[1] as number) - (s[2] as number)) / (s[0] as number)) : null,
      }),
    ];
  });
}

function plain(source: string, rows: { horizon: number; year: number; hit: boolean }[]): HorizonRow[] {
  return HORIZONS.flatMap((horizon) => {
    const g = rows.filter((r) => horizonOf(r.horizon) === horizon);
    if (g.length === 0) return [];
    const hits = g.filter((r) => r.hit).length;
    const ok = g.length >= MIN_N;
    return [
      HorizonRow.parse({
        source_id: source,
        kind: "plain",
        horizon,
        n: g.length,
        target_years: new Set(g.map((r) => r.year)).size,
        hits,
        hit_rate: ok ? round(hits / g.length) : null,
        hit_rate_ci95: ok ? wilson(hits, g.length) : null,
        current_year_hit_rate: null,
        difference: null,
        difference_ci95: null,
      }),
    ];
  });
}

function judgmentRows(claims: Map<string, Claim>, editions: Map<string, SourceEdition>): Map<string, { horizon: number; year: number; hit: boolean }[]> {
  const out = new Map<string, { horizon: number; year: number; hit: boolean }[]>();
  for (const source of readdirSync(RAW).sort()) {
    const f = join(RAW, source, "final-d20.json");
    if (!existsSync(f)) continue;
    const fin = readJson(f) as { hit_rate: unknown; verdicts: { id: string; verdict: string }[] };
    if (!fin.hit_rate) continue; // D11, D31: no published rate
    const rows = [];
    // D21: a Hype Cycle entry has a band, not a date. Its target is the placed year, the upper end of the band.
    const graderFile = join(RAW, source, "verdicts-d16-graderA.json");
    const placed = new Map<string, number>();
    if (source === "gartner-hype-cycle")
      for (const g of (readJson(graderFile) as { verdicts: { id: string; placed_year?: number }[] }).verdicts) if (g.placed_year) placed.set(g.id, g.placed_year);
    for (const v of fin.verdicts) {
      if (!["hit", "partial", "miss"].includes(v.verdict)) continue;
      const id = source.startsWith("envisioning-") ? v.id.replace(/^[a-z]+-(?=\d{4}-\d+$)/, `${source}-`) : v.id;
      const c = claims.get(id);
      const published = c && editions.get(c.source_edition_id)?.published;
      const target = placed.get(v.id) ?? c?.target_date;
      if (!target || !published) continue;
      const year = Number(String(target).slice(0, 4));
      rows.push({ horizon: year - Number(String(published).slice(0, 4)), year, hit: v.verdict === "hit" });
    }
    out.set(source, rows);
  }
  return out;
}

// ---------------------------------------------------------------- write

function main(): void {
  const claims = new Map<string, Claim>();
  for (const f of readdirSync(join(NORMALIZED, "claims")).sort()) if (f.endsWith(".json")) for (const c of readJson(join(NORMALIZED, "claims", f)) as unknown as Claim[]) claims.set(c.id, c);
  const editions = new Map((readJson(join(NORMALIZED, "source_editions.json")) as unknown as SourceEdition[]).map((e) => [e.id, e]));

  const base: BaselineRow[] = [];
  const hor: HorizonRow[] = [];
  for (const f of readdirSync(GRADED).sort()) {
    if (!f.endsWith(".json") || f === "summary.json" || f === "comparison.json") continue;
    const all = readJson(join(GRADED, f)) as unknown as NumericGrade[];
    const rows = all.filter(isGraded).filter((g) => !isAverage(g));
    const source = f.replace(/\.json$/, "");
    base.push(...baselines(source, rows));
    hor.push(...plain(source, rows.map((r) => ({ horizon: r.horizon_years, year: r.target_year, hit: r.verdict === "hit" }))), ...matched(source, rows));
  }
  for (const [source, rows] of judgmentRows(claims, editions)) hor.push(...plain(source, rows));
  hor.sort((a, b) => a.source_id.localeCompare(b.source_id) || a.kind.localeCompare(b.kind) || HORIZONS.indexOf(a.horizon) - HORIZONS.indexOf(b.horizon));
  writeJson(join(OUT, "baseline.json"), base);
  writeJson(join(OUT, "horizon.json"), hor);
  writeText(join(OUT, "README.md"), readme(base, hor));
  console.log(`baseline: ${base.length} rows; horizon: ${hor.length} rows`);
}

const pct = (x: number | null): string => (x === null ? "counts only" : `${Math.round(x * 100)}%`);
const pts = (x: number): string => `${x > 0 ? "+" : ""}${Math.round(x * 100)}`;

function readme(base: BaselineRow[], hor: HorizonRow[]): string {
  const rows = (b: BaselineRow["baseline"]) =>
    base
      .filter((r) => r.baseline === b && r.years === "all" && r.family === "all" && r.horizon === "all")
      .map((r) => {
        const d = r.hit_rate_difference_ci95;
        return `| ${r.source_id} | ${r.n_pairs} of ${r.n_graded} | ${pct(r.publisher_hit_rate)} | ${pct(r.baseline_hit_rate)} | ${r.hit_rate_difference === null || !d ? "" : `${pts(r.hit_rate_difference)} [${pts(d[0])}, ${pts(d[1])}]`} | ${r.mae_ratio ?? ""} | ${(r.reading ?? "").replaceAll("_", " ")} |`;
      });
  const head = "| Source | Pairs | Publisher hits | Baseline hits | Difference, points [95%] | Error ratio | Reading |\n|---|---|---|---|---|---|---|";
  const m = hor.filter((r) => r.kind === "matched" && r.difference !== null && r.difference_ci95);
  return `# Forecasts against a naive baseline, and by horizon

Generated by \`pnpm measure:skill\` (\`src/measure/skill.ts\`). Do not edit by hand. Rules: D73 (baselines) and D74 (horizon) in \`docs/DECISIONS.md\`. Sources in alphabetical order, never ranked (D6, D17).

- \`baseline.json\`: one row per source, baseline, horizon and measure family (\`BaselineRow\`). \`years: calm\` leaves out 2008, 2009, 2020 and 2021.
- \`horizon.json\`: hit rates by horizon (\`HorizonRow\`). \`matched\` compares the same targets with the current-year forecast; \`plain\` is every graded forecast.

## All horizons and measures, against "no change"

${head}
${rows("no_change").join("\n")}

## All horizons and measures, against "recent pattern"

${head}
${rows("recent_pattern").join("\n")}

An error ratio is given only where all rows use one grading rule.

## By horizon, all measures, against both baselines

"Beats" counts the baselines the publisher is better than, by the D73 interval.

| Source | Horizon | Publisher hits | No change | Recent pattern | Beats |
|---|---|---|---|---|---|
${HORIZONS.flatMap((h) => {
    const of = (b: BaselineRow["baseline"]) => base.filter((r) => r.baseline === b && r.years === "all" && r.family === "all" && r.horizon === h && r.reading);
    return of("no_change").flatMap((a) => {
      const b = of("recent_pattern").find((x) => x.source_id === a.source_id);
      const wins = [a, b].filter((x) => x?.reading === "better").length;
      return [{ s: a.source_id, h: HORIZONS.indexOf(h), line: `| ${a.source_id} | ${h.replaceAll("_", " ")} | ${pct(a.publisher_hit_rate)} | ${pct(a.baseline_hit_rate)} | ${b ? pct(b.baseline_hit_rate) : "too few"} | ${wins === 2 ? "both" : wins === 1 ? "one" : "neither"} |` }];
    });
  })
    .sort((x, y) => x.s.localeCompare(y.s) || x.h - y.h)
    .map((x) => x.line)
    .join("\n")}

The publisher's rate is over the forecasts paired with "no change".

## The same targets, further ahead (D74)

| Source | Horizon | Shared targets | Current year | This horizon | Difference, points [95%] |
|---|---|---|---|---|---|
${m.map((r) => `| ${r.source_id} | ${r.horizon.replaceAll("_", " ")} | ${r.n} | ${pct(r.current_year_hit_rate)} | ${pct(r.hit_rate)} | ${pts(r.difference as number)} [${pts((r.difference_ci95 as [number, number])[0])}, ${pts((r.difference_ci95 as [number, number])[1])}] |`).join("\n")}
`;
}

main();
