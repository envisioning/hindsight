# World Economic Forum Top 10 Emerging Technologies: collected editions

Facts only (NOTICE.md): technology name as printed, printed order, one short verbatim sentence, source URL. Nothing here is graded. Claim type: `trend` (D33).

## Verified before extraction

- **Publisher.** World Economic Forum. The list comes from its Global Agenda Council on Emerging Technologies (2012 to 2014), the Meta-Council (2015, 2016), then a steering group convened with Scientific American, and later with Frontiers.
- **First edition: 2012** (15 February 2012). **Latest: 2026** (23 June 2026).
- **Edition id** is the year in the title.
- **No 2022 edition.** 2012 to 2021 make ten editions and the 2023 report calls itself the 11th year. A web search found no 2022 list. Recorded as missing.
- **Horizon.** Some editions say the technologies will have effect in three to five years (2018 and 2026 text). This is a statement about the whole list, so no `horizon` or `target_year` is set on entries.

## Fields

`rank` (print order; not a priority except 2012, which says it is), `label` (name as printed), `section` (null), `quote` (the printed standfirst under the name for 2015 to 2025; a sentence from the entry text for 2012 to 2014 and 2026), `subject` (same as label), `source_url`, `confidence`.

## Editions

| Edition | Title | Published | Status | Entries | Main source |
|---|---|---|---|---|---|
| 2012 | The top 10 emerging technologies for 2012 | 2012-02-15 | complete | 10 | https://web.archive.org/web/20190303235337/https://www.weforum.org/agenda/2012/02/the-2012-top-10-emerging-technologies/ |
| 2013 | The top 10 emerging technologies for 2013 | 2013-02-14 | complete | 10 | https://web.archive.org/web/20160928070320/https://www.weforum.org/agenda/2013/02/top-10-emerging-technologies-for-2013 |
| 2014 | Top 10 emerging technologies for 2014 | 2014-02 | complete | 10 | https://web.archive.org/web/20190124234254/https://www.weforum.org/agenda/2014/09/top-ten-emerging-technologies-2014 |
| 2015 | Top 10 Emerging Technologies of 2015 | 2015-03 | complete | 10 | https://www3.weforum.org/docs/WEF_Top10_Emerging_Technologies_2015.pdf |
| 2016 | Top 10 Emerging Technologies of 2016 | 2016-06 | complete | 10 | https://www3.weforum.org/docs/GAC16_Top10_Emerging_Technologies_2016_report.pdf |
| 2017 | Top 10 Emerging Technologies 2017 | 2017-06 | complete | 10 | https://www3.weforum.org/docs/WEF_Top_10_Emerging_Technologies_report_2017.pdf |
| 2018 | Top 10 Emerging Technologies 2018 | 2018-09 | complete | 10 | http://www3.weforum.org/docs/Top10_Emerging_Technologies_report_2018.pdf |
| 2019 | Top 10 Emerging Technologies 2019 | 2019-06 | complete | 10 | https://www3.weforum.org/docs/WEF_Top_10_Emerging_Technologies_2019_Report.pdf |
| 2020 | Top 10 Emerging Technologies of 2020 | 2020-11 | complete | 10 | https://www3.weforum.org/docs/WEF_Top_10_Emerging_Technologies_2020.pdf |
| 2021 | Top 10 Emerging Technologies of 2021 | 2021-11 | complete | 10 | https://www3.weforum.org/docs/WEF_Top_10_Emerging_Technologies_of_2021.pdf |
| 2022 | (none published) | - | missing | 0 | - |
| 2023 | Top 10 Emerging Technologies of 2023 | 2023-06 | complete | 10 | https://www3.weforum.org/docs/WEF_Top_10_Emerging_Technologies_of_2023.pdf |
| 2024 | Top 10 Emerging Technologies of 2024 | 2024-06 | complete | 10 | https://reports.weforum.org/docs/WEF_Top_10_Emerging_Technologies_of_2024.pdf |
| 2025 | Top 10 Emerging Technologies of 2025 | 2025-06 | complete | 10 | https://reports.weforum.org/docs/WEF_Top_10_Emerging_Technologies_of_2025.pdf |
| 2026 | These are the Top 10 emerging technologies of 2026 | 2026-06-23 | complete | 10 | https://web.archive.org/web/20261015032012/https://www.weforum.org/stories/emerging-technologies/the-top-10-emerging-technologies-of-2026/ |

Total: 140 entries in 14 edition files.

## What could not be read, and why

- weforum.org web pages refuse scripted requests (HTTP 403). The 2012, 2013, 2014 and 2026 lists were read from Wayback Machine snapshots of the WEF pages.
- The 2026 full report PDF returned HTTP 504. The entries come from the WEF story page.
- The WEF press releases were not read. Scientific American reprints were not used.

## Open problems

- 2012 to 2014 and 2026 quotes are sentences chosen from the entry text, not printed standfirsts.
- `published` for 2014 (2014-02) and 2017 (2017-06) is inferred; see the edition notes.
- The 2013 and 2012 lists have no report PDF; the web article is the source.
- No normalize adapter exists for this source. It can use the trend-list adapter in `src/normalize/sources/tier3.ts` (key: label).
