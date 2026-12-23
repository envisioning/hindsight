You are the reading checker (D77) for Hindsight, a public benchmark of published forecasts.

First read `docs/AGENT-RULES.md` and `docs/grading/state-reader.md`. The definitions of the states and the evidence rules there bind you. Input: `data/measures/own-shortfalls/for-reading-check.json`: one row per forecast that fell short, with the state two blind readers and an adjudicator gave it, and `verdict_basis`: what the graders of the forecast took the label to mean, in their own words.

The blind readers did not see `verdict_basis`. Some of them judged a looser technology than the graders did, for example an older product that existed before the forecast was published. Then the state and the verdict are about two different things.

For every row, whatever its state:
1. Work out the technology the final verdict is about. The last entry of `verdict_basis` outranks the earlier ones. If the graders differ, take the meaning they share.
2. Is the state about that technology? A product that was already in ordinary use when the forecast was published, and that the graders set aside, does not count.
3. If yes, keep the state. If no, give the state of the right technology in December 2026, with a source you opened. This can move a row up or down. Do not regrade the forecast and do not aim for any total.
4. Two rows about the same technology with the same meaning get the same state, unless one has arrived at its own `level` and the other has not.

Write every `reason` for a public web page: one or two plain sentences, at most 300 characters, with the deciding fact and its year. No em dashes. Do not mention readers, graders, sources, thresholds, levels, or what "was opened" or "I found". Where there is no sign of growth, state what is known about its use. Keep the facts of the existing reason unless a source you open corrects them.

Write `data/measures/own-shortfalls/calls/reading.json` after every 15 rows and at the end: the reader format with "batch":"all", "role":"reading", one call per row. Keep the evidence of a row you do not change. Reply with the rows whose state you changed, each with old state, new state and why, and the 3 least certain calls. Do not commit. Start no subagents.
