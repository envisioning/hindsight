/**
 * measure:own-timeline: every dated forecast Envisioning published, on the year it named, with its final verdict.
 * No judgment is made here. Reads data/normalized/claims/envisioning-*.json and data/raw/<source>/final-d20.json;
 * writes data/measures/own-timeline/rows.json. The same inputs give a byte-identical file.
 *
 * A 2011 placement that was graded through its 2012 placement is left out, so a technology on both posters counts once.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Claim } from "../schema.ts";
import { OUT as NORMALIZED, RAW, REPO, readJson, writeJson } from "../normalize/lib.ts";

const OUT = join(REPO, "data", "measures", "own-timeline");
/** Source and the prefix of its raw ids. The 2018 radar has no verdicts yet. */
const SETS: [source: string, prefix: string | null][] = [
  ["envisioning-technology", "et"],
  ["envisioning-education", "edu"],
  ["envisioning-health", "health"],
  ["envisioning-horizons", "hz"],
  ["envisioning-2071", null],
];

let undated = 0;
let repeated = 0;
const rows = SETS.flatMap(([source, prefix]) => {
  const claims = readJson(join(NORMALIZED, "claims", `${source}.json`)) as Claim[];
  const verdicts = new Map(
    prefix ? (readJson(join(RAW, source, "final-d20.json")) as { verdicts: { id: string; verdict: string }[] }).verdicts.map((v) => [v.id.replace(`${prefix}-`, `${source}-`), v.verdict]) : [],
  );
  const ids = new Set(claims.map((c) => c.id));
  for (const id of verdicts.keys()) if (!ids.has(id)) throw new Error(`${id}: a verdict without a claim`);
  return claims.flatMap((c) => {
    if (c.note?.includes("Graded once, on its 2012 placement")) {
      repeated++;
      return [];
    }
    if (!/^\d{4}$/.test(c.target_date ?? "")) {
      if (verdicts.has(c.id)) throw new Error(`${c.id}: graded, but no target year`);
      undated++;
      return [];
    }
    return [{ id: c.id, source, label: c.quote ?? c.statement, published: Number(c.source_edition_id.slice(-4)), target: Number(c.target_date), verdict: verdicts.get(c.id) ?? "open" }];
  });
});

mkdirSync(OUT, { recursive: true });
writeJson(join(OUT, "rows.json"), { left_out: { undated, graded_with_2012: repeated }, rows });
console.log(`${rows.length} forecasts; left out: ${undated} without a year, ${repeated} graded with 2012`);
