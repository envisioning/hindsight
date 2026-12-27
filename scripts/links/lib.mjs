// Shared helpers for the subject-technology link pipeline (#59, D48, #117).
// Secrets come from the process environment only and are never written or logged:
//   CMS_WORKER_TOKEN        token of the CMS Worker (scope research:read). Used to read research
//                           tables (envisioning/core#444) and embed texts via the Worker's
//                           embed_texts RPC (@cf/baai/bge-m3, 1024 dims, core#434). CMS_WORKER_URL is optional.
//   CMS_URL, CMS_ANON_KEY   fallback public anon key of the Core CMS (only when research is not on D1)
// LINKS_CACHE: a directory outside git for vectors and CMS snapshots.
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export const REPO = path.resolve(import.meta.dirname, "../..");
export const LINKS = path.join(REPO, "data/links");
export const NORMALIZED = path.join(REPO, "data/normalized");

/** The model and dimensions of the CMS Worker's embeddings (Workers AI via embed_texts RPC, core#434, #117). */
export const EMBEDDING_MODEL = "@cf/baai/bge-m3";
export const EMBEDDING_DIMENSIONS = 1024;
/** Max texts per CMS Worker embed_texts RPC call (core workers/cms/src/embeddings.ts EMBED_BATCH). */
export const EMBED_BATCH = 50;

const USER_AGENT = "Mozilla/5.0";

export function cacheDir() {
	const dir = process.env.LINKS_CACHE;
	if (!dir) throw new Error("set LINKS_CACHE to a directory outside the repo");
	const abs = path.resolve(dir);
	if (abs.startsWith(REPO + path.sep)) throw new Error("LINKS_CACHE must be outside the repo");
	mkdirSync(abs, { recursive: true });
	return abs;
}

export const readJson = (f) => JSON.parse(readFileSync(f, "utf8"));
export const writeJson = (f, v) => {
	mkdirSync(path.dirname(f), { recursive: true });
	writeFileSync(f, JSON.stringify(v, null, "\t") + "\n");
};
export const exists = existsSync;

export const sha256 = (s) => createHash("sha256").update(s, "utf8").digest("hex");

/** Research projects never linked (D52): Map research_slug -> { decision, excluded_at, reason }. */
export function excludedProjects() {
	const f = path.join(LINKS, "excluded-projects.json");
	if (!existsSync(f)) return new Map();
	return new Map(readJson(f).projects.map((p) => [p.research_slug, p]));
}

/** Same recipe as the CMS Worker's `rowText` (core workers/cms/src/embeddings.ts). */
export const technologyText = (t) =>
	[t.title, t.summary, t.description]
		.filter((p) => typeof p === "string" && p.trim())
		.join("\n\n")
		.trim() || "(no text)";

/** Default local priority list of canonical technology slugs (outside the repo, private; #137). */
export function defaultPriorityFile() {
	return process.env.LINKS_PRIORITY_FILE || path.join(os.homedir(), ".factory", "map-technologies.txt");
}

/** Read canonical technology slugs from a local file (one per line, ignoring blanks and # comments). Never log or commit its contents. */
export function loadPrioritySlugs(filePath) {
	if (!filePath || !existsSync(filePath)) return new Set();
	return new Set(
		readFileSync(filePath, "utf8")
			.split(/\r?\n/)
			.map((l) => l.trim())
			.filter((l) => l && !l.startsWith("#")),
	);
}

/** The research group's relations this repo reads (core src/lib/cms-store.ts, CMS_GROUP_RELATIONS.research). */
const RESEARCH_RELATIONS = new Set(["research", "research_metrics", "technologies", "canonical_technologies"]);

let researchStore = null;
/** "d1" when the CMS Worker serves the research group, else "supabase". Read once per run; fails closed. */
async function researchOnWorker() {
	researchStore ??= (async () => {
		const token = process.env.CMS_WORKER_TOKEN;
		if (!token) throw new Error("set CMS_WORKER_TOKEN (CMS Worker token, research:read): it says where the research group is");
		const res = await fetch(`${workerOrigin()}/v1/groups`, { headers: { Authorization: `Bearer ${token}`, "User-Agent": USER_AGENT } });
		if (!res.ok) throw new Error(`CMS Worker /v1/groups answered ${res.status}`);
		const { groups } = await res.json();
		return groups.find((g) => g.group === "research")?.store === "d1";
	})();
	return researchStore;
}
const workerOrigin = () => (process.env.CMS_WORKER_URL || "https://cms.envisioning.workers.dev").replace(/\/$/, "");

/**
 * GET every row of a PostgREST query, 1000 at a time, as the anon role (published rows only).
 * A research relation goes to the CMS Worker once its group is on D1 (envisioning/core#444).
 * `{ postgres: true }` reads Supabase in any case: only for `technologies.embedding`, the
 * OpenAI vectors the Worker does not serve (no longer written since core#434, frozen in Postgres).
 */
export async function cmsRows(query, { postgres = false } = {}) {
	const relation = query.split("?")[0];
	if (!postgres && RESEARCH_RELATIONS.has(relation) && (await researchOnWorker())) {
		const rows = [];
		for (let from = 0; ; from += 1000) {
			const sep = query.includes("?") ? "&" : "?";
			const res = await fetch(`${workerOrigin()}/v1/rest/${query}${sep}limit=1000&offset=${from}`, {
				headers: { Authorization: `Bearer ${process.env.CMS_WORKER_TOKEN}`, "x-cms-role": "anon", "User-Agent": USER_AGENT },
			});
			if (!res.ok) throw new Error(`CMS Worker ${res.status} on ${relation}`);
			const chunk = await res.json();
			rows.push(...chunk);
			if (chunk.length < 1000) return rows;
		}
	}
	const url = process.env.CMS_URL;
	const key = process.env.CMS_ANON_KEY;
	if (!url || !key) throw new Error("set CMS_URL and CMS_ANON_KEY (public anon key)");
	const rows = [];
	for (let from = 0; ; from += 1000) {
		const res = await fetch(`${url}/rest/v1/${query}`, {
			headers: { apikey: key, Authorization: `Bearer ${key}`, "User-Agent": USER_AGENT, Range: `${from}-${from + 999}` },
		});
		if (!res.ok && res.status !== 206) throw new Error(`CMS ${res.status} on ${query.split("?")[0]}`);
		const chunk = await res.json();
		rows.push(...chunk);
		if (chunk.length < 1000) return rows;
	}
}

/** POST /v1/rest/rpc/<fn> on the CMS Worker using CMS_WORKER_TOKEN (scope research:read). */
export async function workerRpc(fn, payload) {
	const token = process.env.CMS_WORKER_TOKEN;
	if (!token) throw new Error("set CMS_WORKER_TOKEN (CMS Worker token, research:read)");
	const res = await fetch(`${workerOrigin()}/v1/rest/rpc/${fn}`, {
		method: "POST",
		headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": USER_AGENT },
		body: JSON.stringify(payload),
	});
	const body = await res.json().catch(() => null);
	return { ok: res.ok, status: res.status, body };
}

/**
 * Embed texts through the CMS Worker's `embed_texts` RPC (@cf/baai/bge-m3, 1024 dims).
 * Chunks to EMBED_BATCH (50) texts per request and logs request counts (never the token) to <cache>/requests.jsonl.
 */
export async function embed(texts, label) {
	if (!process.env.CMS_WORKER_TOKEN) throw new Error("set CMS_WORKER_TOKEN (CMS Worker token, research:read)");
	const normalized = texts.map((t) => String(t ?? "").trim() || "(no text)");
	const out = [];
	for (let offset = 0; offset < normalized.length; offset += EMBED_BATCH) {
		const chunk = normalized.slice(offset, offset + EMBED_BATCH);
		const chunkLabel = normalized.length > EMBED_BATCH ? `${label}+${offset}` : label;
		for (let attempt = 1; ; attempt++) {
			const { ok: httpOk, status, body } = await workerRpc("embed_texts", { texts: chunk });
			const ok =
				httpOk &&
				body?.model === EMBEDDING_MODEL &&
				body?.dimensions === EMBEDDING_DIMENSIONS &&
				Array.isArray(body?.vectors) &&
				body.vectors.length === chunk.length;
			appendFileSync(
				path.join(cacheDir(), "requests.jsonl"),
				JSON.stringify({ at: new Date().toISOString(), label: chunkLabel, n: chunk.length, status, ok, model: body?.model ?? null }) + "\n",
			);
			if (ok) {
				for (const v of body.vectors) {
					if (!Array.isArray(v) || v.length !== EMBEDDING_DIMENSIONS) throw new Error(`got ${v?.length ?? 0} dimensions`);
				}
				out.push(...body.vectors);
				break;
			}
			if (attempt >= 3) {
				const detail = body?.message ?? body?.error ?? (body?.model ? `model=${body.model} dims=${body.dimensions}` : "");
				throw new Error(`embedding failed: ${status} ${JSON.stringify(detail).slice(0, 200)}`);
			}
			await new Promise((r) => setTimeout(r, 2000 * attempt));
		}
	}
	return out;
}

export function unit(v) {
	let n = 0;
	for (const x of v) n += x * x;
	n = Math.sqrt(n) || 1;
	return Float32Array.from(v, (x) => x / n);
}

export function dot(a, b) {
	let s = 0;
	for (let i = 0; i < a.length; i++) s += a[i] * b[i];
	return s;
}

export const cosine = (a, b) => dot(unit(a), unit(b));

/** Vectors cache: <name>.ids.json (ids, order), <name>.f32 (unit vectors, row-major), <name>.meta.json (model, dimensions). */
export function saveVectors(name, ids, vecs) {
	const dir = cacheDir();
	const buf = new Float32Array(ids.length * EMBEDDING_DIMENSIONS);
	vecs.forEach((v, i) => {
		if (v.length !== EMBEDDING_DIMENSIONS) throw new Error(`${name}[${i}]: got ${v.length} dimensions, expected ${EMBEDDING_DIMENSIONS}`);
		buf.set(unit(v), i * EMBEDDING_DIMENSIONS);
	});
	writeFileSync(path.join(dir, `${name}.f32`), Buffer.from(buf.buffer));
	writeJson(path.join(dir, `${name}.ids.json`), ids);
	writeJson(path.join(dir, `${name}.meta.json`), { model: EMBEDDING_MODEL, dimensions: EMBEDDING_DIMENSIONS });
}

export function loadVectors(name) {
	const dir = cacheDir();
	const metaFile = path.join(dir, `${name}.meta.json`);
	if (existsSync(metaFile)) {
		const meta = readJson(metaFile);
		if (meta.model !== EMBEDDING_MODEL || meta.dimensions !== EMBEDDING_DIMENSIONS) {
			throw new Error(`${name} cache is ${meta.model} (${meta.dimensions}d), expected ${EMBEDDING_MODEL} (${EMBEDDING_DIMENSIONS}d)`);
		}
	}
	const ids = readJson(path.join(dir, `${name}.ids.json`));
	const raw = readFileSync(path.join(dir, `${name}.f32`));
	const expectedBytes = ids.length * EMBEDDING_DIMENSIONS * 4;
	if (raw.byteLength !== expectedBytes) {
		throw new Error(
			`${name}.f32 size mismatch: expected ${expectedBytes} bytes for ${ids.length} x ${EMBEDDING_DIMENSIONS}d, got ${raw.byteLength} (stale cache from another model?)`,
		);
	}
	const all = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
	const vecs = ids.map((_, i) => all.subarray(i * EMBEDDING_DIMENSIONS, (i + 1) * EMBEDDING_DIMENSIONS));
	return { ids, vecs };
}

/** Title key for exact matching: the D13 normalized key (case, accents, punctuation, a final plural). */
export { normKey as titleKey } from "../../src/normalize/lib.ts";
