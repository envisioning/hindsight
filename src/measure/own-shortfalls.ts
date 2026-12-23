/**
 * measure:own-shortfalls: where Envisioning's missed and partial forecasts stand today (D77).
 *
 *   node src/measure/own-shortfalls.ts sample     writes sample-b1.json and sample-b2.json for the blind readers
 *   node src/measure/own-shortfalls.ts agreement  writes agreement.json and for-adjudicator.json
 *   node src/measure/own-shortfalls.ts basis      writes for-reading-check.json
 *   node src/measure/own-shortfalls.ts            writes final.json and README.md
 *
 * Reads data/raw/<source>/final-d20.json and data/normalized/claims/<source>.json. Deterministic: the same inputs give the same files.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { Claim } from "../schema.ts";
import { OUT as NORMALIZED, RAW, REPO, readJson, writeJson, writeText } from "../normalize/lib.ts";

const OUT = join(REPO, "data", "measures", "own-shortfalls");
const SEED = "d77:r1";
const SETS = [
  { prefix: "et", source: "envisioning-technology", level: "Mainstream: at least 20% of the target users or households in major markets, or at least 50% of new units shipping with it, or routine use by at least 20% of the relevant industry." },
  { prefix: "edu", source: "envisioning-education", level: "Used in education: at least 5% of learners, teachers or schools in major markets use it." },
  { prefix: "health", source: "envisioning-health", level: "Used in health care: at least 5% of the relevant patients, institutions or procedures use it." },
  { prefix: "hz", source: "envisioning-horizons", level: "Generally available: ordinary customers (consumers, or businesses outside pilots) can buy products or services that use it." },
] as const;

const State = z.enum(["arrived", "growing", "niche", "lab", "overtaken", "unknown"]);
type State = z.infer<typeof State>;
const GROUP: Record<State, string> = { arrived: "early", growing: "early", niche: "niche", lab: "lab", overtaken: "overtaken", unknown: "unknown" };
const GROUPS = ["early", "niche", "lab", "overtaken"];
const KINDS = ["physical", "digital"] as const;
const Call = z
  .object({ id: z.string(), state: State, kind: z.enum(KINDS), reason: z.string().min(1).max(400), evidence: z.array(z.object({ url: z.string().url(), title: z.string().min(1), shows: z.string().min(1) })) })
  .refine((c) => c.state === "unknown" || c.evidence.length > 0, { message: "a known state needs a source" });
type Call = z.infer<typeof Call>;
const CallFile = z.object({ batch: z.string(), role: z.enum(["A", "B", "adjudicator", "reading"]), calls: z.array(Call) });

/** A reader's search results showed text of our own claim pages for these rows, so they always go to the adjudicator. */
const NOT_BLIND = new Set(["hz-2014-046", "health-2012-035", "hz-2014-074", "edu-2012-024"]);

const hash = (s: string) => createHash("sha256").update(`${SEED}:${s}`).digest("hex");
const bySeed = (salt: string) => (a: { id: string }, b: { id: string }) => (hash(salt + a.id) < hash(salt + b.id) ? -1 : 1);
const round = (x: number) => Math.round(x * 1000) / 1000;

type Row = { id: string; claim_id: string; source_id: string; verdict: string; label: string; reading: string; published: number; target: number | null; level: string };
const all: Row[] = SETS.flatMap(({ prefix, source, level }) => {
  const claims = new Map((readJson(join(NORMALIZED, "claims", `${source}.json`)) as Claim[]).map((c) => [c.id, c]));
  const { verdicts } = readJson(join(RAW, source, "final-d20.json")) as { verdicts: { id: string; verdict: string }[] };
  return verdicts.flatMap((v) => {
    const claimId = v.id.replace(new RegExp(`^${prefix}-`), `${source}-`);
    const c = claims.get(claimId);
    if (!c?.quote) throw new Error(`no claim for ${v.id}`);
    if (c.position?.startsWith("QUANTITATIVE")) return []; // a forecast of a number has no state
    const target = /^\d{4}$/.test(c.target_date ?? "") ? Number(c.target_date) : null;
    return [{ id: v.id, claim_id: claimId, source_id: source, verdict: v.verdict, label: c.quote, reading: c.note?.split("Reading: ")[1]?.trim() ?? c.quote, published: Number(c.source_edition_id.slice(-4)), target, level }];
  });
});
const shortfalls = all.filter((r) => r.verdict === "miss" || r.verdict === "partial");
const controls = all.filter((r) => r.verdict === "hit").sort(bySeed("control:")).slice(0, 20);
const sample = [...shortfalls, ...controls].sort(bySeed("order:"));
const half = Math.ceil(sample.length / 2);
const batches = { b1: sample.slice(0, half), b2: sample.slice(half) };
const blind = ({ id, label, reading, published, level }: Row) => ({ id, label, reading, published, level });

const load = (name: string): Call[] => {
  const f = join(OUT, "calls", `${name}.json`);
  return CallFile.parse(readJson(f)).calls;
};
const index = (calls: Call[], want: Row[], what: string) => {
  const m = new Map(calls.map((c) => [c.id, c]));
  const ids = new Set(want.map((r) => r.id));
  if (m.size !== calls.length) throw new Error(`${what}: a row twice`);
  for (const id of m.keys()) if (!ids.has(id)) throw new Error(`${what}: ${id} was not asked`);
  for (const id of ids) if (!m.has(id)) throw new Error(`${what}: ${id} is missing`);
  return m;
};
const kappa = (pairs: [string, string][]) => {
  const n = pairs.length;
  const po = pairs.filter(([a, b]) => a === b).length / n;
  const pe = [...new Set(pairs.flat())].reduce((s, k) => s + (pairs.filter(([a]) => a === k).length / n) * (pairs.filter(([, b]) => b === k).length / n), 0);
  return { n, observed: round(po), kappa: round((po - pe) / (1 - pe)) };
};
const wilson = (k: number, n: number) => {
  const zz = 1.96 ** 2;
  const p = k / n;
  const d = 1 + zz / n;
  const c = (p + zz / (2 * n)) / d;
  const h = (1.96 * Math.sqrt((p * (1 - p)) / n + zz / (4 * n * n))) / d;
  return { k, n, share: round(p), low: round(c - h), high: round(c + h) };
};

/** What the graders of a forecast took its label to mean, oldest first, without their verdict words as a field. */
function basis(r: Row): string[] {
  const dir = join(RAW, r.source_id);
  const out: string[] = [];
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!x || typeof x !== "object") return;
    const o = x as Record<string, unknown>;
    if (o.id === r.id) for (const k of ["reading", "reason", "note"]) if (typeof o[k] === "string" && !out.includes(o[k])) out.push(o[k]);
    Object.values(o).forEach(walk);
  };
  for (const f of ["verdicts-d16-graderA.json", "verdicts-d16-graderB.json", "adjudicated-d20.json", "audit-d11.json", "audit-d11-full.json", "final-d20.json"]) if (existsSync(join(dir, f))) walk(readJson(join(dir, f)));
  return out;
}

function readers() {
  const A = index([...load("reader-A-b1"), ...load("reader-A-b2")], sample, "reader A");
  const B = index([...load("reader-B-b1"), ...load("reader-B-b2")], sample, "reader B");
  const rows = sample.map((r) => ({ r, a: A.get(r.id)!, b: B.get(r.id)! }));
  const same = ({ r, a, b }: (typeof rows)[number]) => a.state === b.state && a.kind === b.kind && !NOT_BLIND.has(r.id);
  const contested = rows.filter((x) => !same(x));
  const agreed = rows.filter(same);
  const check = agreed.sort((x, y) => bySeed("check:")(x.r, y.r)).slice(0, 20);
  const blindRows = rows.filter(({ r }) => !NOT_BLIND.has(r.id));
  const group = kappa(blindRows.map(({ a, b }) => [GROUP[a.state], GROUP[b.state]]));
  const agreement = { rule: "D77", gate: "kappa on group >= 0.6", passes: group.kappa >= 0.6, group, state: kappa(blindRows.map(({ a, b }) => [a.state, b.state])), kind: kappa(blindRows.map(({ a, b }) => [a.kind, b.kind])), contested: contested.length, agreed: agreed.length, not_blind: [...NOT_BLIND] };
  return { A, contested, check, agreement };
}

const mode = process.argv[2];
mkdirSync(join(OUT, "calls"), { recursive: true });
if (mode === "sample") {
  if (existsSync(join(OUT, "calls", "reader-A-b1.json"))) throw new Error("readers have started: the sample is fixed");
  for (const [b, rows] of Object.entries(batches)) writeJson(join(OUT, `sample-${b}.json`), rows.map(blind));
  console.log(`${shortfalls.length} shortfalls, ${controls.length} controls`);
} else if (mode === "agreement") {
  const { contested, check, agreement } = readers();
  writeJson(join(OUT, "agreement.json"), agreement);
  writeJson(join(OUT, "for-adjudicator.json"), { contested: contested.map(({ r, a, b }) => ({ ...blind(r), calls: [a, b] })), check: check.map(({ r, a, b }) => ({ ...blind(r), calls: [a, b] })) });
  console.log(agreement);
} else {
  finish();
}

function finish() {
  const { A, contested, check, agreement } = readers();
  const adj = index(load("adjudicator"), [...contested, ...check].map((x) => x.r), "adjudicator");
  const settled = new Set(contested.map((x) => x.r.id));
  const before = (r: Row) => adj.get(r.id) ?? A.get(r.id)!;
  if (mode === "basis") {
    writeJson(join(OUT, "for-reading-check.json"), shortfalls.map((r) => ({ ...blind(r), ...before(r), verdict_basis: basis(r) })));
    return;
  }
  const checked = index(load("reading"), shortfalls, "reading check");
  const final = (r: Row) => {
    const c = checked.get(r.id) ?? before(r);
    return { id: r.claim_id, source_id: r.source_id, label: r.label, published: r.published, target: r.target, verdict: r.verdict, state: c.state, group: GROUP[c.state], kind: c.kind, reason: c.reason, evidence: c.evidence, ...(checked.has(r.id) && before(r).state !== c.state ? { state_before_reading_check: before(r).state } : {}), status: settled.has(r.id) ? "adjudicated" : adj.has(r.id) ? "checked" : "agreed" };
  };
  const rows = shortfalls.map(final);
  const moved = rows.filter((r) => r.state_before_reading_check);
  const control = controls.map(final);
  const arrived = control.filter((r) => r.state === "arrived").length;
  const changed = check.filter(({ r, a }) => GROUP[adj.get(r.id)!.state] !== GROUP[a.state]).length;
  const shares = (xs: typeof rows) => {
    const known = xs.filter((r) => r.state !== "unknown");
    return { known: known.length, unknown: xs.length - known.length, groups: Object.fromEntries(GROUPS.map((g) => [g, wilson(known.filter((r) => r.group === g).length, known.length)])), states: Object.fromEntries(State.options.map((s) => [s, xs.filter((r) => r.state === s).length])) };
  };
  const kinds = Object.fromEntries(KINDS.map((k) => [k, shares(rows.filter((r) => r.kind === k))]));
  const summary = {
    rule: "D77",
    as_of: "2026-12",
    passes: agreement.passes && arrived >= 16,
    agreement,
    control: { n: control.length, arrived },
    check: { n: check.length, changed_group: changed },
    reading_check: { n: rows.length, changed_state: moved.length, to_early: moved.filter((r) => r.group === "early" && GROUP[r.state_before_reading_check!] !== "early").length, from_early: moved.filter((r) => GROUP[r.state_before_reading_check!] === "early" && r.group !== "early").length },
    all: shares(rows),
    by_kind: KINDS.every((k) => kinds[k]!.known >= 20) ? kinds : null,
    by_source: Object.fromEntries(SETS.map((s) => [s.source, shares(rows.filter((r) => r.source_id === s.source)).states])),
  };
  writeJson(join(OUT, "final.json"), { ...summary, rows, control_rows: control });
  const table = GROUPS.map((g) => { const w = summary.all.groups[g]!; return `| ${g} | ${w.k} | ${Math.round(w.share * 100)}% | ${Math.round(w.low * 100)} to ${Math.round(w.high * 100)}% |`; }).join("\n");
  writeText(
    join(OUT, "README.md"),
    `# Where Envisioning's missed and partial forecasts stand today

Generated by \`pnpm measure:own-shortfalls\` (\`src/measure/own-shortfalls.ts\`). Do not edit by hand. Rule: D77 in \`docs/DECISIONS.md\`. A state never changes a verdict.

- \`sample-b1.json\`, \`sample-b2.json\`: what the blind readers saw. Twenty hits are mixed in as a control.
- \`calls/\`: both readers and the adjudicator, with sources.
- \`agreement.json\`: agreement between the readers. \`for-adjudicator.json\`: disagreements, and 20 agreed calls to check.
- \`final.json\`: one row per forecast, and the shares.

Gate: ${summary.passes ? "passed" : "FAILED, do not publish the shares"}. Kappa on group ${agreement.group.kappa} (floor 0.6). Control hits found arrived: ${arrived} of ${control.length} (floor 16). Agreed calls moved to another group by the check: ${changed} of ${check.length}. States changed by the reading check: ${moved.length} of ${rows.length}.

${rows.length} forecasts, ${summary.all.unknown} with no known state.

| Group | Forecasts | Share | 95% interval |
|---|---|---|---|
${table}
`,
  );
  console.log(JSON.stringify({ ...summary, agreement }, null, 1));
}
