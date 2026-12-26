// Snapshot the published research technologies and their embeddings (#59, D48, #137).
// Usage: CMS_WORKER_TOKEN=... CMS_URL=... CMS_ANON_KEY=... [OPENROUTER_API_KEY=...] LINKS_CACHE=<dir> node scripts/links/snapshot.mjs
//        LINKS_CACHE=<dir> node scripts/links/snapshot.mjs --from-cache
// Reads published `research`, `technologies` and `canonical_technologies` (anon role). Never writes to the CMS.
// Stored OpenAI vectors live in Postgres (frozen since core#434/#444); any published technology in D1 without
// a stored Postgres vector is embedded with the same model (text-embedding-3-large, 1536 dims) when OPENROUTER_API_KEY is set.
// Writes, outside git: <cache>/technologies.json (rows with text, canonical_id, canonical_slug) and technologies.{ids.json,f32,hashes.json}.
// The cache keeps every published technology the CMS returned; projects in data/links/excluded-projects.json
// (D52) are left out of the repo snapshot here and out of the candidates in candidates.mjs.
// Writes, in git: data/links/technologies-snapshot.json (id, URL parts, title, sha256 of the embedding text; no vectors).
// Earlier snapshot entries archived during the CMS prune (envisioning.com#145) are preserved so active links keep their titles/URLs.
// --from-cache: no CMS call; rebuilds the repo snapshot from <cache>/technologies.json (for example after an
// exclusion change), keeping the CMS-side counts and taken_at of the committed snapshot.
import path from "node:path";
import {
	EMBEDDING_DIMENSIONS,
	EMBEDDING_MODEL,
	LINKS,
	cacheDir,
	cmsRows,
	embed,
	excludedProjects,
	exists,
	loadVectors,
	readJson,
	saveVectors,
	sha256,
	technologyText,
	writeJson,
} from "./lib.mjs";

const fromCache = process.argv.includes("--from-cache");
const excluded = excludedProjects();
const dir = cacheDir();
const snapshotFile = path.join(LINKS, "technologies-snapshot.json");
const prevSnapshot = exists(snapshotFile) ? readJson(snapshotFile) : null;

let rows;
let cmsCounts;
let takenAt;
if (fromCache) {
	rows = readJson(path.join(dir, "technologies.json"));
	const { excluded_project, snapshot, preserved_from_earlier_snapshot, ...rest } = prevSnapshot.counts;
	cmsCounts = rest;
	takenAt = prevSnapshot.taken_at;
} else {
	// Load any previously cached vectors keyed by id:text_sha256 so unchanged rows are not re-embedded.
	const cachedVecs = new Map();
	const hashFile = path.join(dir, "technologies.hashes.json");
	if (exists(hashFile) && exists(path.join(dir, "technologies.f32"))) {
		const hashes = readJson(hashFile);
		const { ids, vecs } = loadVectors("technologies");
		ids.forEach((id, i) => cachedVecs.set(`${id}:${hashes[i]}`, Array.from(vecs[i])));
	}

	// Stored OpenAI vectors live in Postgres (frozen there since core#434/#444).
	const pgVecs = new Map();
	if (process.env.CMS_URL && process.env.CMS_ANON_KEY) {
		const pgRows = await cmsRows("technologies?select=id,embedding&embedding=not.is.null&order=id", { postgres: true });
		for (const p of pgRows) {
			if (!p.embedding) continue;
			const vec = typeof p.embedding === "string" ? JSON.parse(p.embedding) : p.embedding;
			if (vec.length !== EMBEDDING_DIMENSIONS) throw new Error(`${p.id}: ${vec.length} dimensions`);
			pgVecs.set(p.id, vec);
		}
	}

	const useWorker = Boolean(process.env.CMS_WORKER_TOKEN);
	const research = await cmsRows("research?select=id,slug,title,published&published=eq.true", { postgres: !useWorker });
	const byProject = new Map(research.map((r) => [r.id, r]));
	const canonicalSlugById = new Map();
	if (useWorker) {
		const canons = await cmsRows("canonical_technologies?select=id,slug&order=id");
		for (const c of canons) canonicalSlugById.set(c.id, c.slug);
	}
	const techs = await cmsRows(
		useWorker
			? "technologies?select=id,research_id,original_id,canonical_id,title,summary,description,updated_at&published=eq.true&order=id"
			: "technologies?select=id,research_id,original_id,title,summary,description,updated_at&published=eq.true&order=id",
		{ postgres: !useWorker },
	);

	rows = [];
	const toEmbed = [];
	let skippedProject = 0;
	let skippedNoVector = 0;
	let embeddedNow = 0;

	const checks = exists(path.join(LINKS, "model-checks.json")) ? readJson(path.join(LINKS, "model-checks.json")) : [];
	const lastCheck = checks.at(-1);
	const canEmbed =
		Boolean(process.env.OPENROUTER_API_KEY) &&
		Boolean(lastCheck?.pass && lastCheck.model === EMBEDDING_MODEL && lastCheck.dimensions === EMBEDDING_DIMENSIONS);

	for (const t of techs) {
		const project = byProject.get(t.research_id);
		if (!project) {
			skippedProject++;
			continue;
		}
		const text = technologyText(t);
		const textHash = sha256(text);
		const vec = cachedVecs.get(`${t.id}:${textHash}`) ?? pgVecs.get(t.id) ?? null;
		const row = {
			id: t.id,
			research_slug: project.slug,
			research_title: project.title,
			original_id: t.original_id,
			...(t.canonical_id ? { canonical_id: t.canonical_id } : {}),
			...(t.canonical_id && canonicalSlugById.has(t.canonical_id) ? { canonical_slug: canonicalSlugById.get(t.canonical_id) } : {}),
			title: t.title,
			summary: t.summary ?? "",
			description: t.description ?? "",
			updated_at: t.updated_at,
			text_sha256: textHash,
			vec,
		};
		if (vec) {
			rows.push(row);
		} else if (!excluded.has(project.slug) && canEmbed) {
			toEmbed.push({ row, text });
		} else {
			skippedNoVector++;
		}
	}

	if (toEmbed.length) {
		for (let i = 0; i < toEmbed.length; i += 100) {
			const batch = toEmbed.slice(i, i + 100);
			const vecs = await embed(
				batch.map((b) => b.text),
				`technologies ${i}`,
			);
			batch.forEach((b, j) => {
				b.row.vec = vecs[j];
				rows.push(b.row);
				embeddedNow++;
			});
			process.stdout.write(`\rembedded technologies ${Math.min(i + 100, toEmbed.length)}/${toEmbed.length}`);
		}
		process.stdout.write("\n");
	}
	rows.sort((a, b) => a.id.localeCompare(b.id));

	writeJson(
		path.join(dir, "technologies.json"),
		rows.map(({ vec, ...r }) => r),
	);
	saveVectors(
		"technologies",
		rows.map((r) => r.id),
		rows.map((r) => r.vec),
	);
	writeJson(
		hashFile,
		rows.map((r) => r.text_sha256),
	);
	cmsCounts = {
		published_projects: research.length,
		published_technologies: techs.length,
		in_unpublished_project: skippedProject,
		without_embedding: skippedNoVector,
		...(embeddedNow ? { embedded_via_openrouter: embeddedNow } : {}),
	};
	takenAt = new Date().toISOString();
}

const kept = rows.filter((r) => !excluded.has(r.research_slug));
const liveIds = new Set(kept.map((r) => r.id));
// Preserve entries from the previous snapshot that are no longer published in D1 (e.g. archived during the prune)
// so existing active links in research.json keep their titles and URLs in publish.mjs.
const preserved = (prevSnapshot?.technologies ?? []).filter((t) => !liveIds.has(t.id) && !excluded.has(t.research_slug));
const merged = [
	...kept.map((r) => ({
		id: r.id,
		research_slug: r.research_slug,
		original_id: r.original_id,
		title: r.title,
		text_sha256: r.text_sha256,
	})),
	...preserved,
].sort((a, b) => a.id.localeCompare(b.id));

const counts = {
	...cmsCounts,
	excluded_project: rows.length - kept.length,
	...(preserved.length ? { preserved_from_earlier_snapshot: preserved.length } : {}),
	snapshot: merged.length,
};
writeJson(snapshotFile, {
	taken_at: takenAt,
	note: "Published technologies in published research projects, with embeddings (text-embedding-3-large at 1536 dimensions). Vectors are not committed. Technologies of excluded projects (data/links/excluded-projects.json, D52) are left out.",
	excluded_projects: [...excluded.keys()].sort(),
	counts,
	technologies: merged,
});
console.log(JSON.stringify(counts));
