// Snapshot the published research technologies and their embeddings (#59, D48, #137, #117).
// Usage: CMS_WORKER_TOKEN=... LINKS_CACHE=<dir> node scripts/links/snapshot.mjs
//        LINKS_CACHE=<dir> node scripts/links/snapshot.mjs --from-cache
// Reads published `research`, `technologies` and `canonical_technologies` from the CMS Worker (anon role). Never writes to the CMS.
// Technology vectors are computed with the CMS Worker's `embed_texts` RPC (@cf/baai/bge-m3, 1024 dims) and cached
// by id:text_sha256 in LINKS_CACHE so unchanged rows are not re-embedded.
// Writes, outside git: <cache>/technologies.json (rows with text, canonical_id, canonical_slug) and technologies.{ids.json,f32,hashes.json,meta.json}.
// The cache keeps every published technology the CMS returned; projects in data/links/excluded-projects.json
// (D52) are left out of the repo snapshot here and out of the candidates in candidates.mjs.
// Writes, in git: data/links/technologies-snapshot.json (id, URL parts, title, sha256 of the embedding text; no vectors).
// Earlier snapshot entries archived during the CMS prune (envisioning.com#145) are preserved so active links keep their titles/URLs.
// --from-cache: no CMS call; rebuilds the repo snapshot from <cache>/technologies.json (for example after an
// exclusion change), keeping the CMS-side counts and taken_at of the committed snapshot.
import path from "node:path";
import {
	EMBED_BATCH,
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
	// Ignore stale caches from a previous embedding model or dimension count.
	const cachedVecs = new Map();
	const hashFile = path.join(dir, "technologies.hashes.json");
	if (exists(hashFile) && exists(path.join(dir, "technologies.f32"))) {
		try {
			const hashes = readJson(hashFile);
			const { ids, vecs } = loadVectors("technologies");
			ids.forEach((id, i) => cachedVecs.set(`${id}:${hashes[i]}`, Array.from(vecs[i])));
		} catch (err) {
			console.log(`ignoring stale technologies cache: ${err.message}`);
		}
	}

	const research = await cmsRows("research?select=id,slug,title,published&published=eq.true");
	const byProject = new Map(research.map((r) => [r.id, r]));
	const canonicalSlugById = new Map();
	const canons = await cmsRows("canonical_technologies?select=id,slug&order=id");
	for (const c of canons) canonicalSlugById.set(c.id, c.slug);
	const techs = await cmsRows(
		"technologies?select=id,research_id,original_id,canonical_id,title,summary,description,updated_at&published=eq.true&order=id",
	);

	rows = [];
	const toEmbed = [];
	let skippedProject = 0;
	let embeddedNow = 0;

	for (const t of techs) {
		const project = byProject.get(t.research_id);
		if (!project) {
			skippedProject++;
			continue;
		}
		const text = technologyText(t);
		const textHash = sha256(text);
		const vec = cachedVecs.get(`${t.id}:${textHash}`) ?? null;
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
		} else {
			toEmbed.push({ row, text });
		}
	}

	if (toEmbed.length) {
		console.log(`${rows.length + toEmbed.length} technologies; ${rows.length} cached; ${toEmbed.length} to embed (${EMBEDDING_MODEL})`);
		for (let i = 0; i < toEmbed.length; i += EMBED_BATCH) {
			const batch = toEmbed.slice(i, i + EMBED_BATCH);
			const vecs = await embed(
				batch.map((b) => b.text),
				`technologies ${i}`,
			);
			batch.forEach((b, j) => {
				b.row.vec = vecs[j];
				rows.push(b.row);
				embeddedNow++;
			});
			process.stdout.write(`\rembedded technologies ${Math.min(i + EMBED_BATCH, toEmbed.length)}/${toEmbed.length}`);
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
		without_embedding: 0,
		...(embeddedNow ? { embedded_via_worker: embeddedNow } : {}),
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
	note: `Published technologies in published research projects, with CMS Worker embeddings (${EMBEDDING_MODEL} at ${EMBEDDING_DIMENSIONS} dimensions). Vectors are not committed. Technologies of excluded projects (data/links/excluded-projects.json, D52) are left out.`,
	excluded_projects: [...excluded.keys()].sort(),
	counts,
	technologies: merged,
});
console.log(JSON.stringify(counts));
