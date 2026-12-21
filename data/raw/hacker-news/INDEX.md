# Ask HN forecast sample

[Final results](final-d20.json) pool forecasts across Hacker News discussions. The [annual list](https://news.ycombinator.com/item?id=50977627) defines the core sample. Other discussions supplement it. Two people can make opposite forecasts about the same event, and both forecasts count. The sample tells us how often the selected forecasts came true. It cannot tell us what most readers expected.

## How we selected forecasts

The [first capture](../crowd-baseline/INDEX.md) favored early comments. We reviewed 245 forecasts with closed deadlines and chose 43 candidates. The [first audit](audit-d11.json) checked 42 proposed verdicts and changed one. WakeMate shipped in December 2010, before the year the forecast named. An arrest forecast lacked enough evidence for a verdict.

For the [second audit](audit-d11-w2.json), we looked for dated events, releases, acquisitions, elections and measurable thresholds. We read beyond the early comments and searched for other Ask HN discussions about the same years. We also checked comments where the first capture had summarized a different forecast. We selected 44 more candidates from comments that had no previous grade. We kept both directions of a forecast, including opposing calls on whether Apple would release a headset in 2022.

For the [third audit](audit-d11-w3.json), we returned to the linked threads and looked for independent forecasts inside lists. We also searched dated comments about products, software, processors, electric vehicles and spaceflight. For ordinary comments we searched for a year or “next year” and checked the posting date. This favors products that readers named in advance. We kept the original forecasts and their IDs.

The `sample` field identifies the annual list or supplemental discussions. The `domain` field identifies technology across both sets. The [selection rule](../../../docs/DECISIONS.md#d69-separate-the-linked-ask-hn-threads-from-other-discussions-amends-d68) explains how to compare them.

Each edition groups annual discussions by the year readers were asked about and ordinary comments by deadline. Its date is the earliest included annual thread opening or comment date. Each forecast has its own posting date, deadline and link to the original comment. The text is a paraphrase. A comment can cover several topics. The first two selections allowed one statement per comment. The third allows independent statements to share a source link. The 2020 discussion also asked about the decade, so some deadlines fall after 2020.

See [the grading rule](../../../docs/DECISIONS.md#d68-grade-a-sample-from-ask-hn-as-one-community-amends-d35) for the selection criteria and limits. We chose the sample by hand. Years with more graded forecasts carry more weight. Several forecasts share an outcome, so the interval can understate uncertainty.

Keep existing rows in place when adding forecasts. Their positions determine permanent Hindsight IDs. Grader files with the suffix `-w2` cover the second selection and `-w3` covers the third. Each file records evidence by forecast ID.
