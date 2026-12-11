// Puts each active link on its canonical node (#119 part 1). The prune (envisioning.com#145)
// archives hub entries and canonical merges move members; a link that knows its node survives
// both. For every active link whose latest row has no canonical_id (or an outdated one), appends a
// row that copies it and adds `canonical_id` (Core CMS technologies.canonical_id). technology_id
// stays: the history of which entry was linked. Method is kept, so a curated link stays curated.
// Reads published technologies with the anon role only. Idempotent.
//
//   CMS_WORKER_TOKEN=... node scripts/links/canonical.mjs [--dry-run]
import path from "node:path";
import { cmsRows, LINKS, readJson, writeJson } from "./lib.mjs";

const RUN = "d119-canon";
const file = path.join(LINKS, "research.json");
const rows = readJson(file);
const state = new Map();
const count = new Map();
for (const r of rows) {
	const k = `${r.subject_id}~${r.technology_id}`;
	count.set(k, (count.get(k) ?? 0) + 1);
	const prev = state.get(k);
	if (prev?.method === "curated" && r.method !== "curated") continue;
	state.set(k, r);
}
const active = [...state.values()].filter((r) => r.status === "active");
const techs = await cmsRows("technologies?select=id,canonical_id&published=eq.true&order=id");
const node = new Map(techs.map((t) => [t.id, t.canonical_id]));
const at = new Date().toISOString();
const added = [];
const unresolved = new Set();
for (const r of active) {
	const c = node.get(r.technology_id);
	if (!c) {
		unresolved.add(r.technology_id);
		continue;
	}
	if (r.canonical_id === c) continue;
	const k = `${r.subject_id}~${r.technology_id}`;
	const n = count.get(k) + 1;
	count.set(k, n);
	const { similarity, ...rest } = r;
	added.push({
		...rest,
		...(similarity === undefined ? {} : { similarity }),
		id: `${k}#${n}`,
		canonical_id: c,
		agent: "canonical:core-cms",
		reason: `canonical node added (#119); relation unchanged from ${r.id}`,
		run: RUN,
		created_at: at,
	});
}
console.log(`active ${active.length}, on a node now ${active.length - unresolved.size - added.length}, added ${added.length}, technology without a node or unpublished ${unresolved.size}`);
if (!process.argv.includes("--dry-run") && added.length) writeJson(file, [...rows, ...added]);
