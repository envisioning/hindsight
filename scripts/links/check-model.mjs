// Embedding trap check (AGENTS.md, Traps): re-embed snapshot technology rows via the CMS Worker's
// embed_texts RPC and compare against both the snapshot vectors and the CMS Worker's Vectorize index.
// Usage: CMS_WORKER_TOKEN=... LINKS_CACHE=<dir> node scripts/links/check-model.mjs [n=2]
// Needs the snapshot (snapshot.mjs). Exits non-zero when any cosine is 0.9 or below.
// Appends the result to data/links/model-checks.json.
import path from "node:path";
import {
	EMBEDDING_DIMENSIONS,
	EMBEDDING_MODEL,
	LINKS,
	cacheDir,
	dot,
	embed,
	exists,
	loadVectors,
	readJson,
	sha256,
	technologyText,
	unit,
	workerRpc,
	writeJson,
} from "./lib.mjs";

const n = Number(process.argv[2] ?? 2);
const rows = readJson(path.join(cacheDir(), "technologies.json"));
const { ids, vecs } = loadVectors("technologies");
// Prefer rows that have a stored vector in Vectorize so we also confirm embed_texts matches cms-technologies-m3.
const vecIdsRes = await workerRpc("technology_vector_ids", {});
const vectorizeIds = vecIdsRes.ok && Array.isArray(vecIdsRes.body?.ids) ? new Set(vecIdsRes.body.ids) : null;
const pool = vectorizeIds?.size ? rows.filter((r) => vectorizeIds.has(r.id)) : rows;
// Fixed picks spread over the table: the rows at 1/3 and 2/3 (then further fractions for n > 2).
const picks = Array.from({ length: n }, (_, i) => pool[Math.floor(((i + 1) * pool.length) / (n + 1))]);
const fresh = await embed(picks.map(technologyText), "check-model");
const results = [];
for (let i = 0; i < picks.length; i++) {
	const t = picks[i];
	const cosine = Number(dot(unit(fresh[i]), vecs[ids.indexOf(t.id)]).toFixed(4));
	let vectorize_cosine = null;
	if (vectorizeIds?.has(t.id)) {
		const search = await workerRpc("search_technologies_by_query_embedding", {
			query_embedding: fresh[i],
			min_similarity: 0.2,
			match_limit: 10,
		});
		if (search.ok && Array.isArray(search.body)) {
			const hit = search.body.find((h) => h.research_slug === t.research_slug && h.original_id === t.original_id);
			if (hit && typeof hit.similarity === "number") vectorize_cosine = Number(hit.similarity.toFixed(4));
		}
	}
	results.push({
		technology_id: t.id,
		title: t.title,
		text_sha256: sha256(technologyText(t)),
		cosine,
		...(vectorize_cosine !== null ? { vectorize_cosine } : {}),
	});
}
const pass = results.every((r) => r.cosine > 0.9 && (r.vectorize_cosine === undefined || r.vectorize_cosine > 0.9));
const file = path.join(LINKS, "model-checks.json");
const log = exists(file) ? readJson(file) : [];
log.push({ checked_at: new Date().toISOString(), model: EMBEDDING_MODEL, dimensions: EMBEDDING_DIMENSIONS, threshold: 0.9, pass, results });
writeJson(file, log);
for (const r of results) {
	const vz = r.vectorize_cosine !== undefined ? ` (vectorize ${r.vectorize_cosine})` : "";
	console.log(`${r.cosine}${vz}  ${r.title}`);
}
console.log(pass ? "PASS" : "FAIL: stored vectors do not match this model; stop");
if (!pass) process.exit(1);
