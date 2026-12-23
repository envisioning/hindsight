// Final verdicts for a judgment source under D20.
// Usage: node scripts/final-d20.mjs <source>
// Reads data/raw/<source>/: agreement-d16.json (two blind graders),
// adjudicated-d20.json (third agent on contested claims, optional),
// audit-d11.json (auditor agent on a sample of agreed claims, optional),
// audit-d11-pass<N>.json (re-check passes of the same sample, D24; a later pass's
// record replaces the earlier record of the same claim; earlier passes are never edited),
// adjudicated-d20-pass<N>.json (re-check passes of any published verdict, D24, D66),
// adjudicated-d20-w<N>.json and audit-d11-w<N>.json (grading wave N of the source, D26).
// audit-d11-full.json (audit of every other verdict in the rate, agreed or adjudicated, D75, optional).
// Writes data/raw/<source>/final-d20.json.
// Order: agreed verdict, then the audit (correct replaces it, contest removes it),
// then the adjudicator for claims the graders disagreed on, then the full audit (D75), then disputes.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const source = process.argv[2];
if (!source || !/^[a-z0-9-]+$/.test(source)) throw new Error("usage: final-d20.mjs <source>");
// HINDSIGHT_RAW_DIR: grade a folder outside this repo with the same rules (internal calls, D65).
const dir = path.resolve(process.env.HINDSIGHT_RAW_DIR ?? path.resolve(import.meta.dirname, "../data/raw"), source);
const read = (f) => (existsSync(path.join(dir, f)) ? JSON.parse(readFileSync(path.join(dir, f), "utf8")) : null);

const agreement = read("agreement-d16.json");
if (!agreement) throw new Error(`${source}: no agreement-d16.json`);
const waveFiles = (re) =>
	readdirSync(dir)
		.map((f) => f.match(re))
		.filter(Boolean)
		.sort((a, b) => Number(a[1]) - Number(b[1]))
		.map((m) => m[0]);
const adjudicated = read("adjudicated-d20.json") ?? { verdicts: [] };
for (const f of waveFiles(/^adjudicated-d20-w(\d+)\.json$/)) adjudicated.verdicts.push(...read(f).verdicts);
// Re-check passes (D24): adjudicated-d20-pass<N>.json re-decides claims that ended ungradable without page access.
// A later pass replaces the earlier decision of the same claim; earlier files are never edited.
const adjPassFiles = waveFiles(/^adjudicated-d20-pass(\d+)\.json$/);
// A pass made because a grading rule changed names that rule (D66). It is kept apart, so the row can say what the verdict was before.
const RULE_CHANGES = new Set(["D66"]);
const recheck = new Map();
const ruleRecheck = new Map();
for (const f of adjPassFiles) {
	const { rule, verdicts } = read(f);
	const ruleChange = RULE_CHANGES.has(rule);
	for (const v of verdicts) {
		const rec = { ...v, pass: Number(f.match(/pass(\d+)/)[1]) };
		if (ruleChange) ruleRecheck.set(v.id, { ...rec, rule });
		else {
			recheck.set(v.id, rec);
			ruleRecheck.delete(v.id); // a later ordinary pass replaces it
		}
	}
}
const audit = read("audit-d11.json");
const auditPasses = readdirSync(dir)
	.map((f) => f.match(/^audit-d11-pass(\d+)\.json$/))
	.filter(Boolean)
	.map((m) => [Number(m[1]), m[0]])
	.sort((a, b) => a[0] - b[0]);
if (audit && auditPasses.length) {
	const sample = new Set(audit.sample ?? []);
	for (const [n, f] of auditPasses) {
		for (const [id, rec] of Object.entries(read(f).records ?? {})) {
			if (!sample.has(id)) throw new Error(`${f}: ${id} is not in the audit sample`);
			audit.records[id] = { ...rec, pass: n };
		}
	}
}
const waveAudits = waveFiles(/^audit-d11-w(\d+)\.json$/);
if (audit) {
	for (const f of waveAudits) {
		const w = read(f);
		for (const id of w.sample ?? []) if (audit.sample.includes(id)) throw new Error(`${f}: ${id} is already in an earlier audit sample`);
		audit.sample = [...audit.sample, ...(w.sample ?? [])];
		Object.assign(audit.records, w.records ?? {});
	}
}

const rows = [];
for (const c of agreement.consensus ?? []) {
	const rec = audit?.records?.[c.id];
	if (rec?.decision === "correct") rows.push({ id: c.id, verdict: rec.corrected_verdict, status: "corrected", was: c.verdict, reason: rec.note ?? "" });
	else if (rec?.decision === "contest") rows.push({ id: c.id, verdict: "contested", status: "contested", was: c.verdict, reason: rec.note ?? "" });
	else rows.push({ id: c.id, verdict: c.verdict, status: rec ? "audited" : "agreed" });
}
const adj = new Map((adjudicated?.verdicts ?? []).map((v) => [v.id, v]));
for (const [id, v] of recheck) adj.set(id, v);
for (const c of agreement.contested ?? []) {
	const a = adj.get(c.id);
	rows.push(
		a
			? { id: c.id, verdict: a.verdict, status: a.pass ? "rechecked" : "adjudicated", graderA: c.graderA, graderB: c.graderB, reason: a.reason ?? "", ...(a.pass ? { pass: a.pass } : {}) }
			: { id: c.id, verdict: "contested", status: "contested", graderA: c.graderA, graderB: c.graderB },
	);
}

// Claims both graders called unfalsifiable (D20: the adjudicator may take them). An
// adjudicated one is a row; the rest are counted here, as the consensus list leaves them out.
for (const u of agreement.unfalsifiable_agreed ?? []) {
	const a = adj.get(u.id);
	if (a) rows.push({ id: u.id, verdict: a.verdict, status: "adjudicated", graderA: "unfalsifiable", graderB: "unfalsifiable", reason: a.reason ?? "" });
}

// Both graders ungradable, re-decided by a re-check pass (D24): a row; the rest stay counted as ungradable.
for (const u of agreement.ungradable_agreed ?? []) {
	const r = recheck.get(u.id);
	if (r) rows.push({ id: u.id, verdict: r.verdict, status: "rechecked", graderA: "ungradable", graderB: "ungradable", reason: r.reason ?? "", pass: r.pass });
}

// A pass made under a changed rule may re-decide any verdict (D66). `was` is the verdict before the change.
// The audit record of the claim stays as it was and still counts in the audit error rate.
const agreedWithoutRow = new Map([
	...(agreement.unfalsifiable_agreed ?? []).map((u) => [u.id, "unfalsifiable"]),
	...(agreement.ungradable_agreed ?? []).map((u) => [u.id, "ungradable"]),
]);
for (const [id, v] of ruleRecheck) {
	let row = rows.find((r) => r.id === id);
	if (!row) {
		const verdict = agreedWithoutRow.get(id);
		if (!verdict) throw new Error(`pass ${v.pass}: ${id} is not a graded claim of ${source}`);
		rows.push((row = { id, verdict }));
	}
	const { verdict, was, graderA, graderB } = row;
	Object.assign(row, { verdict: v.verdict, status: "rechecked", was: verdict, graderA: graderA ?? was ?? verdict, graderB: graderB ?? was ?? verdict, reason: v.reason ?? "", pass: v.pass, rule: v.rule });
}

// Full audit (D75): every verdict in the rate that the D11 sample did not cover. A confirm on an adjudicated
// verdict keeps its status; a correct or a contest replaces it, as for an agreed verdict.
const adjudicatedCount = rows.filter((r) => r.status === "adjudicated").length;
const full = Object.entries(read("audit-d11-full.json")?.records ?? {});
const inRate = new Set(["hit", "partial", "miss"]);
const checked = new Set(rows.filter((r) => r.status === "audited" || r.status === "corrected").map((r) => r.id));
for (const [id, rec] of full) {
	const row = rows.find((r) => r.id === id);
	if (!row) throw new Error(`audit-d11-full.json: ${id} has no verdict`);
	if (audit?.records?.[id]) throw new Error(`audit-d11-full.json: ${id} is already in the D11 sample`);
	if (!["agreed", "adjudicated"].includes(row.status)) throw new Error(`audit-d11-full.json: ${id} has status ${row.status}`);
	checked.add(id);
	if (rec.decision === "confirm") {
		if (row.status === "agreed") row.status = "audited";
		else row.audit = "confirm";
	} else if (rec.decision === "correct") {
		if (!rec.corrected_verdict || rec.corrected_verdict === row.verdict) throw new Error(`audit-d11-full.json: ${id} is corrected to the same verdict`);
		Object.assign(row, { was: row.verdict, verdict: rec.corrected_verdict, status: "corrected", reason: rec.note ?? "" });
	} else if (rec.decision === "contest") Object.assign(row, { was: row.verdict, verdict: "contested", status: "contested", reason: rec.note ?? "" });
	else throw new Error(`audit-d11-full.json: ${id} has decision ${rec.decision}`);
}

// Disputes (D29): data/raw/<source>/disputes.json, append-only. The latest record per claim applies;
// an upheld dispute replaces the verdict and keeps the earlier one in `was`.
const disputes = read("disputes.json")?.disputes ?? [];
const latestDispute = new Map();
for (const d of disputes) latestDispute.set(d.claim_id, d);
for (const [id, d] of latestDispute) {
	const row = rows.find((r) => r.id === id);
	if (!row) throw new Error(`disputes.json: issue #${d.issue} is about ${id}, which has no row in final-d20`);
	row.dispute = { issue: d.issue, outcome: d.outcome };
	if (d.outcome === "upheld" && d.verdict_after !== row.verdict) Object.assign(row, { was: row.verdict, verdict: d.verdict_after, status: "disputed", reason: d.reason ?? "" });
}

function wilson(k, m, z = 1.96) {
	if (!m) return null;
	const p = k / m;
	const d = 1 + (z * z) / m;
	const c = p + (z * z) / (2 * m);
	const r = z * Math.sqrt((p * (1 - p)) / m + (z * z) / (4 * m * m));
	return [(c - r) / d, (c + r) / d].map((x) => Math.round(x * 1000) / 1000);
}

const rowIds = new Set(rows.map((r) => r.id));
const counts = {};
for (const r of rows) counts[r.verdict] = (counts[r.verdict] ?? 0) + 1;
const agreedUnfalsifiable = (agreement.agreed?.unfalsifiable ?? 0) - (agreement.unfalsifiable_agreed ?? []).filter((u) => rowIds.has(u.id)).length;
if (agreedUnfalsifiable) counts.unfalsifiable = (counts.unfalsifiable ?? 0) + agreedUnfalsifiable;
const agreedUngradable = (agreement.ungradable_agreed?.length ?? 0) - (agreement.ungradable_agreed ?? []).filter((u) => rowIds.has(u.id)).length;
if (agreedUngradable) counts.ungradable = (counts.ungradable ?? 0) + agreedUngradable;
const MIN_RATE_N = 20;
// A source whose rule forbids a pooled rate (D31 Eurasia: top risks and red herrings never merge)
// carries rate-policy.json {"pooled_rate": false, "see": "<file>", "reason": "..."}.
const ratePolicy = read("rate-policy.json");
const hits = counts.hit ?? 0;
const graded = hits + (counts.partial ?? 0) + (counts.miss ?? 0);
const recs = [...Object.values(audit?.records ?? {}), ...full.map(([, rec]) => rec)];
const auditOut = audit || full.length
	? {
			sample: (audit ? (audit.sample?.length ?? Object.keys(audit.records).length) : 0) + full.length,
			audited: recs.length,
			confirmed: recs.filter((r) => r.decision === "confirm").length,
			corrected: recs.filter((r) => r.decision === "correct").length,
			contested: recs.filter((r) => r.decision === "contest").length,
		}
	: null;
if (auditOut && auditPasses.length) auditOut.passes = [1, ...auditPasses.map(([n]) => n)];
if (auditOut && waveAudits.length) auditOut.waves = ["w1", ...waveAudits.map((f) => f.match(/w\d+/)[0])];
if (auditOut) auditOut.error_rate = auditOut.audited ? Math.round(((auditOut.corrected + auditOut.contested) / auditOut.audited) * 1000) / 1000 : null;
if (auditOut && full.length) {
	const of = (d) => full.filter(([, rec]) => rec.decision === d).length;
	auditOut.full = { audited: full.length, confirmed: of("confirm"), corrected: of("correct"), contested: of("contest") };
}
// D28, D75: errors the audit found are already fixed. The error rate widens the interval on both sides
// for the share of the rate that no auditor has checked (a re-decided verdict counts as not checked).
if (auditOut) {
	const rated = rows.filter((r) => inRate.has(r.verdict));
	auditOut.unaudited_share = rated.length ? Math.round((rated.filter((r) => !checked.has(r.id) || r.status === "rechecked" || r.status === "disputed").length / rated.length) * 1000) / 1000 : null;
}
const stillWrong = typeof auditOut?.error_rate === "number" && typeof auditOut.unaudited_share === "number" ? auditOut.error_rate * auditOut.unaudited_share : null;
const widen = (ci, e) => (ci && typeof e === "number" ? [Math.max(0, Math.round((ci[0] - e) * 1000) / 1000), Math.min(1, Math.round((ci[1] + e) * 1000) / 1000)] : null);

const out = {
	// The source's grading rule, as the graders recorded it (D16 unless a source rule replaces it, e.g. D37).
	rule: read("verdicts-d16-graderA.json")?.rule ?? "D16",
	process: `D20: two blind graders (D7), adjudicator on disagreements, agent audit of agreed verdicts (D11)${full.length ? " and of every other verdict in the rate (D75)" : ""}`,
	kappa: agreement.kappa,
	n: rows.length + agreedUnfalsifiable + agreedUngradable,
	counts,
	// D11: no rate below 20 graded claims; counts only. A rate policy can withhold the pooled rate (D31).
	...(ratePolicy?.pooled_rate === false ? { rate_withheld: `${ratePolicy.reason} See ${ratePolicy.see}.` } : graded < MIN_RATE_N ? { rate_withheld: `D11: ${graded} graded claims, fewer than ${MIN_RATE_N}; counts only.` } : {}),
	hit_rate:
		graded >= MIN_RATE_N && ratePolicy?.pooled_rate !== false
			? { hits, of_graded_hit_partial_miss: graded, rate: Math.round((hits / graded) * 10000) / 10000, wilson95: wilson(hits, graded), audit_adjusted95: widen(wilson(hits, graded), stillWrong) }
			: null,
	hit_or_partial_rate: graded >= MIN_RATE_N && ratePolicy?.pooled_rate !== false ? Math.round(((hits + (counts.partial ?? 0)) / graded) * 10000) / 10000 : null,
	adjudicated: adjudicatedCount,
	...(disputes.length ? { disputes: { records: disputes.length, upheld: rows.filter((r) => r.status === "disputed").length } } : {}),
	...(adjPassFiles.length ? { rechecked: rows.filter((r) => r.status === "rechecked").length, recheck_passes: adjPassFiles } : {}),
	audit: auditOut,
	verdicts: rows.sort((a, b) => a.id.localeCompare(b.id)),
};
writeFileSync(path.join(dir, "final-d20.json"), `${JSON.stringify(out, null, 1)}\n`);
const { verdicts, ...summary } = out;
console.log(source, JSON.stringify(summary));
