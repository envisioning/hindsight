// Record the calls of one Signals Briefing (D65, envisioning/envisioning.com#163).
//
//   node scripts/envisioning-calls/add.mjs <briefing-calls.json> [--dry-run] [--private-dir <dir>]
//   node scripts/envisioning-calls/add.mjs --check
//
// Input: a BriefingCalls file (src/schema.ts): the briefing and its 1 to 5 calls. See README.md.
// - A public call (visibility "public", made_public set) is appended to
//   data/raw/envisioning-calls/<YYYY-MM>.json, the month of the briefing date.
// - An internal call (the default) never enters this public repo. The script prints its
//   validated record for the briefing's internal document, or writes it to --private-dir,
//   which must lie outside this repo.
// Append-only: a call_id that exists with other content stops the script; the same content is skipped.
// --check validates every raw file and fails on an internal call or a duplicate call_id.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BriefingCalls, EnvisioningCall, EnvisioningCallsFile } from "../../src/schema.ts";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SOURCE = "envisioning-calls";
const DIR = path.join(REPO, "data", "raw", SOURCE);

const INDEX_MD = `# Envisioning's own calls (D65)

The dated calls that Envisioning's Signals Briefings make ("we expect X by a date, 60% likely, and we'll know because Y"), recorded when MZ makes them public and graded like any other forecast (D20) once \`resolves_by\` has passed. Tracked in envisioning/envisioning.com#163 and #126.

This folder holds public calls only. Internal calls (the default, for example the calls in a sample briefing sent to a prospect) stay in the briefing's internal document until MZ makes them public (D65). \`node scripts/envisioning-calls/add.mjs --check\` fails on an internal call here.

## Files

One file per month, \`<YYYY-MM>.json\` (\`EnvisioningCallsFile\` in \`src/schema.ts\`), the month of the briefing date. Written only by \`scripts/envisioning-calls/add.mjs\` (see its README). Append-only.

## Shape

Each entry: \`call_id\` (\`<briefing id>#<n>\`, never reused), \`briefing\` (\`id\`, \`title\`, \`date\`, optional \`url\` and \`analyst\`), \`call\`, \`subject\`, \`subject_kind\`, \`resolves_by\`, \`probability\` (1 to 99, in percent, D67), \`resolution\` (what settles the call), \`visibility\` (\`public\`), \`made_public\`, \`recorded\`.
`;

const fail = (msg) => {
	console.error(`envisioning-calls: ${msg}`);
	process.exit(1);
};
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const today = () => new Date().toISOString().slice(0, 10);
const issues = (r) => r.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");

function rawFiles() {
	if (!existsSync(DIR)) return [];
	return readdirSync(DIR).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort();
}

/** Every raw file parses, every call is public, every call_id is unique. `pending` replaces one file's content before it is written. */
function check(pending) {
	const files = new Set(rawFiles());
	if (pending) files.add(pending.file);
	const seen = new Map();
	let n = 0;
	for (const f of [...files].sort()) {
		const r = EnvisioningCallsFile.safeParse(pending?.file === f ? pending.data : readJson(path.join(DIR, f)));
		if (!r.success) fail(`${f}: ${issues(r)}`);
		if (`${r.data.edition}.json` !== f) fail(`${f}: edition ${r.data.edition} does not match the file name`);
		for (const e of r.data.entries) {
			if (e.visibility !== "public") fail(`${f}: ${e.call_id} is ${e.visibility}; internal calls never enter this repo (D65)`);
			if (seen.has(e.call_id)) fail(`${f}: ${e.call_id} is also in ${seen.get(e.call_id)}`);
			seen.set(e.call_id, f);
			n++;
		}
	}
	return n;
}

/** The record of each call, in briefing order. */
function records(input) {
	return input.calls.map((c, i) => {
		const r = EnvisioningCall.safeParse({ ...c, call_id: `${input.briefing.id}#${i + 1}`, briefing: input.briefing, recorded: today() });
		if (!r.success) fail(`call ${i + 1}: ${issues(r)}`);
		return r.data;
	});
}

/** Same call, ignoring the recording day and the briefing url (added when the briefing gets a public page). */
const comparable = (c) => {
	const { url: _url, ...briefing } = c.briefing;
	return JSON.stringify({ ...c, recorded: "", briefing });
};
const sameCall = (a, b) => comparable(a) === comparable(b);

function writePublic(calls, dryRun) {
	if (calls.length === 0) return;
	const known = new Map();
	for (const f of rawFiles()) for (const e of readJson(path.join(DIR, f)).entries) known.set(e.call_id, e);
	const fresh = [];
	for (const c of calls) {
		const prev = known.get(c.call_id);
		if (prev === undefined) fresh.push(c);
		else if (!sameCall(prev, c)) fail(`${c.call_id} is recorded with other content; records are append-only. Use a new briefing id or a new call number.`);
		else console.log(`public: ${c.call_id} is recorded already, skipped`);
	}
	if (fresh.length === 0) return;
	const edition = fresh[0].briefing.date.slice(0, 7);
	const file = path.join(DIR, `${edition}.json`);
	const data = existsSync(file) ? readJson(file) : { source: SOURCE, edition, published: edition, sources: [], entries: [] };
	data.entries.push(...fresh);
	for (const u of fresh.map((c) => c.briefing.url).filter(Boolean)) if (!data.sources.includes(u)) data.sources.push(u);
	const r = EnvisioningCallsFile.safeParse(data);
	if (!r.success) fail(`${edition}.json: ${issues(r)}`);
	check({ file: `${edition}.json`, data: r.data });
	for (const c of fresh) console.log(`public: ${c.call_id} -> data/raw/${SOURCE}/${edition}.json${dryRun ? " (dry run, not written)" : ""}`);
	if (dryRun) return;
	mkdirSync(DIR, { recursive: true });
	writeFileSync(file, `${JSON.stringify(r.data, null, "\t")}\n`);
	const index = path.join(DIR, "INDEX.md");
	if (!existsSync(index)) writeFileSync(index, INDEX_MD);
	console.log(`next: git add data/raw/${SOURCE} && pnpm manifest && pnpm normalize, then open the PR (README.md)`);
}

function writeInternal(calls, privateDir, dryRun, briefingId) {
	if (calls.length === 0) return;
	const block = `${JSON.stringify(calls, null, 2)}\n`;
	if (privateDir === undefined) {
		console.log(`internal: ${calls.map((c) => c.call_id).join(", ")}. Nothing written to this repo (D65).`);
		console.log("Paste this record into the briefing's internal document, under \"Calls for Hindsight\":");
		console.log("```json hindsight-calls");
		process.stdout.write(block);
		console.log("```");
		return;
	}
	const dir = path.resolve(privateDir);
	const rel = path.relative(REPO, dir);
	if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) fail(`--private-dir ${dir} is inside this public repo; internal calls never enter it (D65)`);
	const file = path.join(dir, SOURCE, `${briefingId}.json`);
	if (existsSync(file)) {
		const prev = readJson(file);
		if (prev.length === calls.length && prev.every((p, i) => sameCall(p, calls[i]))) return console.log(`internal: ${file} holds these calls already, skipped`);
		fail(`${file} exists with other content; records are append-only`);
	}
	console.log(`internal: ${calls.map((c) => c.call_id).join(", ")} -> ${file}${dryRun ? " (dry run, not written)" : ""}`);
	if (!dryRun) {
		mkdirSync(path.dirname(file), { recursive: true });
		writeFileSync(file, block);
	}
}

const args = process.argv.slice(2);
if (args.includes("--check")) {
	console.log(`envisioning-calls: ${check()} public calls, all valid`);
	process.exit(0);
}
const dryRun = args.includes("--dry-run");
const pd = args.indexOf("--private-dir");
const privateDir = pd >= 0 ? args[pd + 1] : undefined;
if (pd >= 0 && privateDir === undefined) fail("--private-dir needs a directory");
const inputPath = args.find((a, i) => !a.startsWith("--") && (pd < 0 || i !== pd + 1));
if (inputPath === undefined) fail("usage: add.mjs <briefing-calls.json> [--dry-run] [--private-dir <dir>] | --check");

const parsed = BriefingCalls.safeParse(readJson(inputPath));
if (!parsed.success) fail(`${inputPath}: ${issues(parsed)}`);
const all = records(parsed.data);
writePublic(
	all.filter((c) => c.visibility === "public"),
	dryRun,
);
writeInternal(
	all.filter((c) => c.visibility === "internal"),
	privateDir,
	dryRun,
	parsed.data.briefing.id,
);
