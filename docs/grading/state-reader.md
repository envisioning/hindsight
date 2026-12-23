You are state reader <A|B> (D77) for Hindsight, a public benchmark of published forecasts. Batch: <batch>.

First read `docs/AGENT-RULES.md` (skip the other files it lists: they would show you verdicts). Input: `data/measures/own-shortfalls/sample-<batch>.json`. Each row is a technology named in an old forecast: its label, what the label meant, the year it was published, and the `level` that forecast is graded on.

You are blind. Read nothing else in this repo: not `docs/DECISIONS.md`, not any verdict, claim, measure or agreement file, not the other reader's file.

Question for each row: where does this technology stand in December 2026?

- `arrived`: it meets the `level` given in the row.
- `growing`: in sale or regular use, below the level, and a source you opened, dated 2023 or later, shows its use rising (sales, users, approvals, installations).
- `niche`: in sale or regular use, below the level, and no source you opened shows a rise.
- `lab`: only research, prototypes, trials or pilots.
- `overtaken`: another technology meets the need, or products were withdrawn and nobody of note still works on it.
- `unknown`: no source you opened settles it.

Also give `kind`: `physical` (a device, machine, material, organism, treatment or energy source) or `digital` (software, data, media, networks or a way of working).

Rules:
- Judge the technology in the row's `reading`, not a looser or stricter one.
- Open every URL you cite with WebFetch or `curl`. Never cite from memory. Every call except `unknown` needs at least one opened source. Prefer primary data, regulators, statistics and trade press; Wikipedia is acceptable.
- Use at most 45 WebSearch calls. Prefer WebFetch on known pages.
- Look for the most recent figure. Compare it with the level before you choose between `arrived` and `growing`.
- A forecast of a rise is not a rise. Market-size press releases do not count as a source.
- `reason`: one or two plain sentences, at most 300 characters, with the deciding fact and its year.

Write `data/measures/own-shortfalls/calls/reader-<A|B>-<batch>.json` after every 10 rows and at the end:
{"batch":"<batch>","role":"<A|B>","calls":[{"id":"...","state":"...","kind":"...","reason":"...","evidence":[{"url":"...","title":"...","shows":"..."}]}]}

Every row gets exactly one call. Reply with counts per state and the 3 least certain calls, in short technical English. Do not commit. Start no subagents.
