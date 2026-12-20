# Envisioning's own calls (D65)

Records the two or three dated calls that each Signals Briefing makes, so that they are graded later like any forecast (D20). Tracked in envisioning/envisioning.com#163; publishing the graded record is envisioning/envisioning.com#126. The prospect-brief skill (envisioning/envisioning.com#161, envisioning/foresight-skill) follows the steps below.

## Visibility

Every call has `visibility`: `internal` (the default) or `public`.

- **internal**: the call stays in the briefing's internal document in Starlings (`/work/briefs/<briefing>`, section "Calls for Hindsight"). It never enters this repo: the repo is public, and a sample briefing for a prospect is not published until MZ says so. It is graded all the same when `resolves_by` has passed (D65).
- **public**: only after MZ makes the call public. Set `visibility: "public"` and `made_public` (the day MZ said so). The script appends it to `data/raw/envisioning-calls/<YYYY-MM>.json`. From there it is a normal source: normalize, grading, the site and the envisioning.com MCP (`search_hindsight`, `get_hindsight_claim`).

The site and the MCP read this repo only, so they cannot show an internal call. `add.mjs --check` and `pnpm normalize` both stop on an internal call in `data/raw/envisioning-calls/`.

## Input: one file per briefing

A `BriefingCalls` file (`src/schema.ts`). `example.json` is a format sample with placeholders, not a call.

| Field | What |
|---|---|
| `briefing.id` | Stable slug, unique across briefings, for example `signals-briefing-2027-q1-energy-storage`. Never a client name. |
| `briefing.title` | The briefing's title. Never a client name. |
| `briefing.date` | The date the briefing carries, `YYYY-MM-DD`. Its month is the raw edition. |
| `briefing.url` | Public address. Only on public calls. |
| `briefing.analyst` | The named analyst on the byline. Optional. |
| `calls[].call` | The call as the briefing states it: what we expect, by when. Up to 400 characters. |
| `calls[].subject` | What the call is about, as a Hindsight subject would name it (a technology, a market, a rule). |
| `calls[].subject_kind` | `technology` (default), `quantity`, `risk` or `other`. |
| `calls[].resolves_by` | The day by which the call is settled, `YYYY-MM-DD`. |
| `calls[].probability` | How likely the analyst thinks the call is, in whole percent, 1 to 99, as the briefing says (D67). |
| `calls[].resolution` | "We'll know because ...": the observable that settles the call. |
| `calls[].visibility` | `internal` (default) or `public`. |
| `calls[].made_public` | Required for `public`: the day MZ made the call public. |

The script adds `call_id` (`<briefing id>#<n>`, the call's place in the briefing, never reused) and `recorded` (today).

## What a call must be (D67)

- One event, so its verdict is a hit or a miss. Split a call with two parts into two calls.
- "Will", with a percentage. Never "could" or "may" (D66).
- A number where the event has one, a date, and a public source that will settle it and already publishes that measure.

## Steps for the prospect-brief skill

1. When the analyst has written the calls (the top 300 words of the briefing), write the briefing's calls file in a scratch folder outside this repo. Copy each call word for word. Leave `visibility` out (internal).
2. From a clone of this repo: `node scripts/envisioning-calls/add.mjs <calls file>`. It validates the file and prints the internal record as a `json hindsight-calls` block. It writes nothing to the repo.
3. Paste that block into the briefing's Starlings document under the heading "Calls for Hindsight". That block is the record of the calls until MZ makes them public.
4. Log on the lead: the briefing id and the call ids.

## When MZ makes calls public

1. In the briefing's calls file, set `visibility: "public"` and `made_public` on each call MZ named. Keep the call text, the order and the briefing id the same, so the `call_id` stays the same. Add `briefing.url` if the briefing has a public page.
2. In a worktree of this repo: `node scripts/envisioning-calls/add.mjs <calls file>`, then `node scripts/envisioning-calls/add.mjs --check`.
3. `git add data/raw/envisioning-calls`, `pnpm manifest`, `pnpm normalize`, `pnpm typecheck`, `pnpm build`.
4. Open a PR titled `Envisioning calls: <briefing id>` that lists the call ids, their `resolves_by` dates and MZ's decision to publish (date and where he said it).
5. In the briefing's Starlings document, add `made_public` to the same calls.

`search_hindsight` lists a claim only under a subject that is linked to a research technology (D48). So linking is a required step, not a deferred one: after `pnpm normalize`, run the links steps for the call's subjects (`scripts/links/`, `data/links/README.md`; the upkeep of #74) and `pnpm links`, in the same PR. A call whose subject has no research technology is graded and shown on the site, but `search_hindsight` does not list it.

## Grading

When `resolves_by` has passed, the call is graded under D20 (two blind graders, adjudicator, audit), the same as any forecast.

- Public calls: in this repo, as for every judgment source.
- Internal calls: with the same scripts, in a scratch folder outside this repo. The coordinating session writes each briefing's "Calls for Hindsight" block to a calls file and runs `node scripts/envisioning-calls/add.mjs <calls file> --private-dir <scratch>`, which writes `<scratch>/envisioning-calls/<briefing id>.json`. The graders write `verdicts-d16-grader<A|B>.json` into `<scratch>/envisioning-calls/`, with the `call_id` as the claim id. Then `HINDSIGHT_RAW_DIR=<scratch> node scripts/agreement-d16.mjs envisioning-calls`, the adjudicator, `HINDSIGHT_RAW_DIR=<scratch> node scripts/audit-sample.mjs envisioning-calls`, the auditor, and `HINDSIGHT_RAW_DIR=<scratch> node scripts/final-d20.mjs envisioning-calls`. The verdicts from `final-d20.json` go back into the briefing's Starlings document under "Hindsight verdicts". Nothing is committed here. If MZ later makes the call public, its verdict files come with it.

After grading, the client hears the result: the next briefing lists every call that came due since the last one under "How our calls turned out", with its wording, percentage and date unchanged, the verdict, and the source that settled it. The list follows the due date and leaves no miss out. No rate or calibration figure below 20 graded calls (D11).

The graders must not see the briefing's other text or Envisioning's view of the outcome, only the call, its date, `resolves_by` and `resolution`.

## Run

```
node scripts/envisioning-calls/add.mjs <calls file>                         # validate; public calls to data/raw, internal calls printed
node scripts/envisioning-calls/add.mjs <calls file> --dry-run               # validate only, write nothing
node scripts/envisioning-calls/add.mjs <calls file> --private-dir <dir>     # internal calls to <dir>/envisioning-calls/<briefing id>.json (outside this repo)
node scripts/envisioning-calls/add.mjs --check                              # every raw file valid, public only, no duplicate call_id
```

Append-only: a `call_id` that is recorded with other content stops the script. The same content is skipped.
