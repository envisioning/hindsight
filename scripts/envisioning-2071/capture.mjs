// Reconstruct the public cards. The array order is part of the D15 identity.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import assert from "node:assert/strict";

const root = "https://techradar.worldgovernmentsummit.org/";
const files = ["app/data/main.json", "app/extras.json", "app/app.js"];
const inputs = files.map(file => readFileSync(join(process.argv[2], file)));
const { data } = JSON.parse(inputs[0]);
const { predictions, intro } = JSON.parse(inputs[1]);
const script = inputs[2].toString();
assert.match(script, /if\(t\._id==n\._id\)return t\.prediction=n\.year,e=!0,!1/);
assert.match(script, /Math\.round\(t\.prediction\)/);
assert.match(intro.en, /widespread global use/);
assert.match(intro.en, /In 2018/);
const seen = new Set();
const entries = [];
for (const collection of data.collections) {
  for (const { _id, name } of collection.technologies) {
    assert(_id && name && !seen.has(_id));
    seen.add(_id);
    const matches = predictions.filter(p => p._id === _id);
    assert(matches.length && matches.every(p => Number.isFinite(p.year)));
    const year = matches[0].year;
    const displayed = Math.round(year);
    entries.push({
      id: "envisioning-2071-2018-" + String(entries.length + 1).padStart(3, "0"),
      label: name, category: collection.name, kind: "technology",
      source_url: root + "app/data/" + _id + ".json", source_id: _id,
      raw_year: year, placed_year: displayed,
      claim: name + " reaches widespread global use around " + displayed,
      confidence: "high",
      ...(matches.length > 1 ? { note: "The card uses the first match. Later unused positions: " + matches.slice(1).map(p => p.year).join(", ") + "." } : {}),
    });
  }
}
const edition = {
  edition: "2018", published: "2018", status: "complete", title: "Welcome to 2071",
  author: "Envisioning", sources: [root, ...files.map(file => root + file)],
  sha256: Object.fromEntries(files.map((file,i) => [file,createHash("sha256").update(inputs[i]).digest("hex")])),
  frame: "Each card estimates the year of widespread global use. The coordinate retains the original precision.",
  unused_predictions: predictions.filter(p => !seen.has(p._id)).map(p => ({source_id:p._id,label:p.name,raw_year:p.year})),
  entries,
};
const frozen = new URL("../../data/raw/envisioning-2071/2018.json", import.meta.url);
if (process.argv.includes("--check")) assert.deepEqual(edition, JSON.parse(readFileSync(frozen)));
else console.log(JSON.stringify(edition,null,2));
