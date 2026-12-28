# Forrester: Predictions (technology)

Facts only: one short quote (400 characters or less) per prediction, with its source URL. No paid reports. The files do not record how any prediction turned out.

## Series

Forrester publishes "Predictions <year>" announcements in the autumn of the year before. The edition is the forecast year.

Scope rule, the same for every year: the headline predictions in Forrester's own public announcement of that year's technology predictions. That is the company-wide or technology/tech-leadership announcement (press release or official blog post), plus the AI announcement where one exists. Marketing, CX, sales and workplace-only lists are out. A prediction that appears in two announcements of one edition is kept once.

`complete` means that all the announcements in scope that were found were read. `partial` means that a part of the scope was not found. Neither word refers to the paid reports.

## Editions

| Edition | Published | Status | Stated count | Found | Source |
| --- | --- | --- | --- | --- | --- |
| 2015 | 2014-11-10 | partial | not stated | 2 | [Internet Archive](https://web.archive.org/web/20221005122340id_/https://www.forrester.com/blogs/14-11-10-cios_will_lead_the_digital_change_or_be_usurped_in_2015/) |
| 2016 | 2015-11-11 | partial | not stated | 2 | [Internet Archive](https://web.archive.org/web/20221006172549id_/https://www.forrester.com/blogs/15-11-11-predictions_2016_welcome_to_the_digital_savvy_customer_obsessed_cio/) |
| 2017 | 2016-10-27 | partial | not stated | 5 | [Internet Archive](https://web.archive.org/web/20221004235746id_/https://www.forrester.com/blogs/16-10-31-2017_cio_predictions_cios_push_for_speed_amid_volatility/), [Internet Archive](https://web.archive.org/web/20220927072117id_/https://www.forrester.com/blogs/16-10-27-predictions_2017_the_year_of_action/) |
| 2018 | 2017-11-06 | complete | not stated | 21 | [Internet Archive](https://web.archive.org/web/20221005191513id_/https://www.forrester.com/press-newsroom/forresters-2018-technology-predictions/), [blog](https://www.forrester.com/blogs/predictions-2018-ai-hard-fact-treat-it-like-a-plug-and-play-panacea-and-fail/), [blog](https://www.forrester.com/blogs/predictions-2018-cios-will-lead-organizations-to-say-farewell-to-the-chief-digital-officer/) |
| 2019 | 2018-11-05 | complete | not stated | 10 | [PR Newswire](https://www.prnewswire.com/news-releases/forrester-releases-2019-predictions-300747808.html), [blog](https://www.forrester.com/blogs/predictions-2019-cios-dont-put-the-cart-before-the-horse/), [blog](https://www.forrester.com/blogs/predictions-2019-ai-artificial-intelligence/) |
| 2020 | 2019-10-28 | complete | not stated | 10 | [release](https://www.forrester.com/press-newsroom/forrester-releases-2020-predictions/), [blog](https://www.forrester.com/blogs/predictions-2020-cio/), [blog](https://www.forrester.com/blogs/predictions-2020-ai/) |
| 2021 | 2020-10-15 | complete | not stated | 7 | [release](https://www.forrester.com/press-newsroom/forrester-predictions-2021-digitally-advanced-firms-will-have-a-sustained-advantage-over-their-competitors/), [blog](https://www.forrester.com/blogs/predictions-2021-winning-cios-get-future-fit/), [blog](https://www.forrester.com/blogs/predictions-2021-the-time-is-now-for-ai-to-shine/) |
| 2022 | 2021-10-26 | complete | not stated | 8 | [release](https://www.forrester.com/press-newsroom/forresters-north-america-predictions-2022-the-30-of-companies-that-insist-on-a-fully-in-office-model-will-find-that-their-employees-simply-wont-accept-it/), [blog](https://www.forrester.com/blogs/predictions-2022-leading-tech-execs-will-shift-from-short-term-problem-solving-to-long-term-innovation/), [blog](https://www.forrester.com/blogs/predictions-for-2022-successfully-riding-the-next-wave-of-ai/) |
| 2023 | 2022-10-25 | complete | not stated | 6 | [blog](https://www.forrester.com/blogs/predictions-2023-tech-leaders/), [blog](https://www.forrester.com/blogs/predictions-2023-ai/) |
| 2024 | 2023-10-24 | complete | not stated | 10 | [release](https://www.forrester.com/press-newsroom/forrester-predictions-2024/), [blog](https://www.forrester.com/blogs/predictions-2024-tech-leadership/), [blog](https://www.forrester.com/blogs/predictions-2024-artificial-intelligence/) |
| 2025 | 2024-10-22 | complete | not stated | 10 | [release](https://www.forrester.com/press-newsroom/forrester-predictions-2025-tech-security/), [blog](https://www.forrester.com/blogs/predictions-2025-artificial-intelligence/), [blog](https://www.forrester.com/blogs/predictions-2025-tech-leadership/) |
| 2026 | 2025-10-08 | complete | not stated | 9 | [release](https://www.forrester.com/press-newsroom/forrester-tech-security-2026-predictions/), [blog](https://www.forrester.com/blogs/predictions-2026-ai-moves-from-hype-to-hard-hat-work/), [blog](https://www.forrester.com/blogs/predictions-2026-tech-leadership/) |
| 2027 | 2026-10-21 | complete | not stated | 9 | [release](https://www.forrester.com/press-newsroom/forresters-2027-technology-and-security-predictions-ai-will-account-for-20-of-all-business-technology-spend/), [blog](https://www.forrester.com/blogs/predictions-2027-disruption-unleashed/), [blog](https://www.forrester.com/blogs/predictions-2027-the-seat-at-the-table-comes-with-a-few-surprises/) |

Totals: 13 editions (2015 to 2027), 109 predictions. 10 editions complete, 3 partial. 2014 and earlier: missing.

## How the pages were read

`curl` fetched the raw HTML. `scripts/forrester-predictions/build.py` cuts each quote from the page text and fails if the quote is not in that text. Where the live page was gone or had no body, the Internet Archive copy was used (2015, 2016, 2017, 2018 release). The 2019 company release is the PR Newswire copy.

## Entry fields

`rank` is the order of reading, not a ranking by Forrester. `target_year` is the forecast year unless the text names another. `metric`, `value` and `unit` are filled only where the text gives a number. `confidence` is the confidence that the entry is a headline technology prediction and is read correctly.

## Open problems

- 2014 and earlier: missing. Searches found only topic-level analyst posts and paid reports, and no company-wide or CIO technology announcement. The Internet Archive listing for late-2012 posts returned HTTP 503, so that check is not done.
- 2015 to 2017: partial. No AI announcement post was found. The 2015 and 2016 texts are prose, so the choice of headline sentences is a judgment.
- 2017 rank 1 is worded as a need, not as a forecast (confidence low).
- `stated_count` is null in every edition. The announcements show a selection, and the full lists are in paid reports.
- Scope calls: the US healthcare IT item in the 2018 release, the lead items of the 2024 company release, and the 2019 item on blockchain in advertising are included. Trust, employee monitoring, remote-work policy, marketing, CX, B2B buying, venture capital and regulation-only items from mixed announcements are mostly out. A second reader could draw this line differently.
- Not read: event preview releases, topic blogs (infrastructure, cloud, security, regions) and budget planning guides.
