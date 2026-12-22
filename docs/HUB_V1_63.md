# Hub V1.63: twenty milestone checks, a new look from football and basketball hubs, and a season after WEC (22 Dec 2026)

**The owner's ask (22 Dec):** twenty milestone checks for the hub, the features that need to be built, all of the UI
polished, and the best performance hubs in football and basketball as the model for it.

## The twenty checks
**Staff → Roadmap** (Peta jalan), for admins, the Head Coach and assistant coaches; the same list is in
[MILESTONES.md](MILESTONES.md).
- Five groups of four: foundation, coverage, athlete readiness, better decisions, event days.
- Each check says exactly when it passes. A page that exists but is not used, or not proven, is "under way", not passed.
- Six are counted from the hub's own records each time the page opens (1, 5, 7, 13, 15, 19). A person looks at the others;
  the page says when that was last done.
- Sixteen features under the checks, in the order to build them, each with its size and the checks it would pass.
- The target of 70 for practice quality is a proposal: the Head Coach confirms or changes it.

## What the reference hubs do, and what the hub took from them
Read from the makers' public help pages, release notes and product pages. No logos, colours, screens or code were
copied, and none of their products was opened: what is adopted is how they arrange information.

| Platform (sport) | What it does well | In the hub now |
|---|---|---|
| Teamworks AMS, formerly Smartabase (basketball, many sports) | A side menu that is always there and shows only what a person may open; quick actions on the home page ([help page](https://help.teamworks.com/ams/s/article/your-guide-to-the-updated-ams-web-app)) | Side menu on laptops, icon rows on phones; every section a person can open stays visible |
| Kitman Labs iP (football, basketball) | One line per player or squad: availability, minutes, load, in the same order every day ([reporting](https://www.kitmanlabs.com/platform/sports-analytics-reporting/), [use case](https://www.kitmanlabs.com/blog/use-case-which-athletes-are-available-and-still-not-getting-minutes/)) | One line per national team on the Main dashboard |
| Catapult OpenField Cloud (football, basketball) | A home page of a few widgets; the simplest report that answers the coach's question ([home page](https://support.catapultsports.com/hc/en-us/articles/360000420655-Openfield-Cloud-Homepage), [advice](https://support.catapultsports.com/hc/en-us/articles/360001236376-How-do-core-Catapult-users-help-their-coaching-staff-understand-the-performance-reports)) | One strip of key numbers per page; long lists folded; one main action per page |
| KINEXON PERFORM (basketball, football) | A value always shown against its target ([relative analysis](https://kinexon-sports.com/blog/metric-standardization-relative-analysis-introducing-an-easy-way-to-contextualize-athlete-performance/)) | Practice quality as a bar with a mark at the target |
| Hudl Statsbomb and Wyscout (football) | A team page opens with the team, its form and its next match ([release notes](https://www.hudl.com/releases/statsbomb)) | Every title page opens with the team, its last five sessions, its last seven days and its next event |
| SAP Sports One (football) | Match preparation on one page for coaches and players ([SAP](https://news.sap.com/2024/06/german-national-team-dfb-sap-technology-european-championship/)) | The season line: next event, countdown, what comes after, and how the last one went |

The rule behind all of it is from [Buchheit's "Want to see my report, coach?"](https://journal.aspetar.com/en/archive/volume-6-targeted-topic-straight-science/want-to-see-my-report-coach): fewer numbers, shown simply, and discussed.

## What changed on screen
- **A season instead of one event.** `src/core/season.js` holds the events with a public source. Every countdown, match
  form, brief and default title follows the next one: FIFAe Finals (Tokyo, 11–17 Jan 2027), then SEA Games (18–29 Sep
  2027). An event with one source only, or without days, is shown but never counted down to. The last event stays with
  its results for sixty days: IESF WEC 2026, overall champion (gold in Dota 2, MLBB and MLBB Women, bronze in PUBG
  Mobile; [IESF](https://iesf.org/news/indonesia-grand-champion-wec26-main)).
- **Main dashboard:** the season line, one strip of numbers, one line per national team.
- **Juara Umum board:** the plan's estimates beside the WEC results; evidence now counts the scrim reports.
- **Title pages:** the team at the top, then the page.
- **Users & access:** one line per person, opened to edit.
- **Phones:** tables of sentences read as one block per row; the camp calendar, attendance buttons and match checklist
  fit; no page slides sideways at 360 px.
- **Everywhere:** red only for the main action, the current page and a problem; "not enough data" is grey, not amber;
  days written as "23 Nov"; the pages that still read half English in Indonesian are translated.

## Not changed
- Who may see what, the database, the server functions, Coach Donny's system (`vendor/donny-monitoring`).
- No section was hidden: the V1.57 rule (everything a person can open is on the menu) still holds.

## Speed (measured 22 Dec, simulated phone, sign-in page)
First visit about 1 second on 4G (9 Mbps) and about 4 seconds on slow 4G (1.6 Mbps); under half a second after that.
Check 18 asks for 3 seconds on slow 4G.

## Put it live (needs the go-ahead)
Website only: merge to `main`. No database change and no function to deploy.

## Not checked
- The website against the live database (tests use a stand-in, as before).
- Real phones: the screens were checked in Chrome at 360, 375, 820, 1366 and 1440 px, light and dark, both languages.
- Dates of the FIFAe Finals and the SEA Games come from public pages read on 22 December; PB ESI confirms entries.

## Tests
- `tests/milestones.test.js`: twenty checks in five groups, in both languages; each live check passes and fails where it
  should; the document is the module.
- `tests/season.test.js`: the countdown moves on by itself and never to an unconfirmed event; dates; the season line's
  labels; the last five and the last seven days.
- `tests/web/web_ui.test.js`: the Roadmap is there for the Head Coach and not for a title coach or leadership.
- Tests written for WEC 2026 dates now use dates that do not expire.
