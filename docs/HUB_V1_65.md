# Hub V1.65 (in progress): seven models, and polish for the match day (24 Dec 2026)

Plan and reasons: [PLAN_V1_65.md](PLAN_V1_65.md). The version number moves to 1.65.0 when the open steps are done.

## New
| Step | What it is | Where |
|---|---|---|
| 1–7 | **One learning model per team:** what wins, the distance to a champion, patterns, what to practise first, opponents, a training road | Team → AI model |
| 8 | **Careful with few games.** The advice was tested on 2,000 made-up teams per game; the result stands on each page | AI model → How good is it? |
| 10 | **Athlete page:** last games, change, goals, attendance, what the coaches wrote. Nothing about health | Every name in a squad |
| 11 | **Who can train today:** three answers per player, no reason | My day |
| 12 | **Match day without internet:** the match pages open and send later what was typed | Match-day runbook |
| 13 | **Video links with their minute:** at key moments, findings, habits of opponents | Scrim reports, AI model |
| 14 | On phones the number boxes of a report stand side by side | Scrim reports |

## Put it live (needs the go-ahead)
Run `20261223120000_event_reviews.sql`, then `20261224010000_day_status.sql`, then merge to `main`.
The models, the offline part and the video links need no database update.

## Open
- Step 14: a faster MLBB game entry, the report timed in taps and seconds, every page once more at 360 px.
- Step 9: the accessibility and keyboard check of the new pages.
- Step 15: more Dota 2 training data. Step 16: guide texts.
- Not checked: the live database, real phones.
