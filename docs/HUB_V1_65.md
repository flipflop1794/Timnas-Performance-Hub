# Hub V1.65 (in progress): seven models, and polish for the match day (24 Dec 2026)

Plan and reasons: [PLAN_V1_65.md](PLAN_V1_65.md).

## New
| Step | What it is | Where |
|---|---|---|
| 1–7 | **One learning model per team:** what wins, the distance to a champion, patterns, what to practise first, opponents, a training road | Team → AI model |
| 8 | **Careful with few games.** The advice was tested on 2,000 made-up teams per game; the result stands on each page | AI model → How good is it? |
| 10 | **Athlete page:** last games, change, goals, attendance, what the coaches wrote. Nothing about health | Every name in a squad |
| 11 | **Who can train today:** three answers per player, no reason | My day |
| 12 | **Match day without internet:** the match pages open and send later what was typed | Match-day runbook |
| 13 | **Video links with their minute:** at key moments, findings, habits of opponents | Scrim reports, AI model |
| 14 | **A game by tapping:** result, first or second pick, one portrait per player. An MLBB game of a known team is nine taps and no typing (four more for the key moments). Optional parts are folded on phones, and a half-typed game survives a closed browser | Scrim reports, MLBB and Dota 2 |
| 14 | A Dota 2 game no longer needs K/D/A. Choosing Dire turns all ten rows round | Scrim reports |
| 14 | **PUBG Mobile, eFootball and CS2 reports:** the matches give the totals, penalty boxes appear only after a shoot-out, date and writer share a row on phones | Scrim reports |
| 17 | **Match day, played through with the FIFAe Finals:** My day opens with today's match, the checklist shows clock times, a match can be changed (opponent drawn later, new time) or taken off, results and notes between games can be corrected. All of it also without a connection | My day, Tournament |
| 17 | Live scouting asks what the game has: formations and halves for eFootball, maps for CS2, no bans where there are none | Live scouting |
| 17 | PUBG Mobile enters a lobby and a place, not an opponent and a win; nothing is prepared against an opponent still to be drawn; results of the last seven days stand on the main dashboard | Tournament, Main dashboard |
| 17 | The note between games is a third shorter on a phone (calls per player are folded), and the noted games fill in the score and the result of the series | Between games |
| 17 | My day for several teams: today's sessions come first, older ones without a result follow; the end of the day names the open teams in one line | My day |
| 17 | The camp plan loads when it is opened: about 8 KB less on everybody's first visit. The browser check without a network (`tools/offline_check.mjs`) now also corrects a match, a result and a note | Speed, checks |
| 14 | Dota 2 report: side and result alone are folded under the games with players; the meta page asks what to retire only when there is something | Scrim reports, Meta |
| 14 | Support staff's daily report: about a quarter shorter on a phone. The whole-team part and "not in the list" are folded, the line for the coach shows once it is ticked | Daily report |
| 14 | My day per role: leadership sees the facts without buttons for forms they cannot save; the sport scientist sees today's wellbeing near the top; "Log the result" shows once a session has started; an empty queue is one line | My day |
| 14 | Scrims page: planned and overdue sessions stand above the planning form | Scrims |
| 14 | Match day with two people: an open form follows a colleague's change; two notes of one game can each be corrected and count once; a match removed on one phone while another saves its result stays; yesterday's match stays until its result is in; times such as "7.30 pm" are read, and the checklist says when a line falls on the day before (`tests/web/matchday_two_web.test.js`) | Match day |
| 15 | **Typed text stays where it belongs:** a button clears only its own form; another opponent, team or player starts with its own fields; a colleague's roster, attendance and camp answers join yours | Every page with a form |
| 16 | Live scouting sends every note, also those typed while one is on its way, and a corrected brief replaces the first; notes not sent yet are named before signing out | Live scouting |
| 17 | A planned scrim can be cancelled without a score; a second tap no longer saves twice; a refused save is never shown as saved | Scrims, opponent card, rival rosters |
| 18 | Rules: the formats of the finished WEC 2026 stand folded until somebody enters the next event's format; sources open with a tap. Camp answers: one line per team. Live scouting opens on the team that plays next, with fields side by side | Rules, Camp, Live scouting |
| 18 | A half-typed new report is set aside while an old one is corrected, and comes back | Reports |
| 18 | On a phone the attendance of several teams is one line per team, and the camp plan names the teams without a plan in one line | Camp |
| 14 | Planning a session: date and time, kind and format side by side on a phone; partner level, stand-in and owner folded | Scrims |
| 17 | In the week of a team's own event no number of scrim reports is asked | My day, reports |
| 14 | On phones the number boxes of a report stand side by side; every page measured at 360 px in both languages | Everywhere |
| 8 | **The first advice counts how unsure each level is.** A point counted at a champion's level over few games stays on the list and says so; the page tells where the same advice for every team is just as good | AI model |
| 9 | axe-core on the new pages, light and dark, phone and laptop: the boxes of a Dota 2 game had no names for a screen reader, now they do | Everywhere |
| 17 | **Two people on one page:** what a colleague saves joins what you are writing; where both wrote the same line, both are shown (event review, weekly summary, season calendar) | Tournament, Weekly summary |
| 16 | Guide: the AI model, video links, who can train today, a venue without internet | Guide |
| 16 | **Another team, opponent, match, week or camp day opens with its own values.** Text typed for one record is never carried into the next, and a list nobody touched follows the database | Everywhere |
| 16 | A slow save: other buttons can be pressed meanwhile, a second tap does not save twice, and a refused save keeps the text | Everywhere |
| 16 | A reload while an old report is being corrected brings back the new report that was half typed; logging a result never overwrites the report open for correction | Reports, support team |
| 16 | An entry from live scouting that gets no answer in 15 seconds stays on the phone and is sent again | Live scouting |
| 14 | Shorter pages on a phone: guide, roadmap, rivals, rules, camp plan, runbook and the PUBG pages fold what is not needed first | Everywhere |
| 8 | PUBG: matches without a drop spot no longer count as a spot of their own; shares use only the matches where the field was filled in | PUBG team page |
| 16 | The advice from Dota 2 and PUBG match data (problem, reason, drill, success) is in Indonesian too | Dota 2, PUBG, Coaching cycle |
| 16 | Support report: a group session that was typed but not added stops the save, so it cannot vanish | Support team |
| 16 | Check-ins and training loads for a whole team: after a save the next player is chosen and the date stays | Wellbeing |
| 16 | Two saves at once: each form empties only when its own save has worked, and an error message stays until it is read | Everywhere |
| 16 | Camp plan: exercises typed for one weekday come back with that day, and the page names the days not saved yet | Pelatnas |
| 16 | Camp plan: saving a day, a week or the exercises works right after opening the page, without tapping a team first | Pelatnas |
| 16 | Saving a rival's players or the roster on the daily check now says so. Every button of every page was pressed for six roles: none does nothing without a word | Everywhere |
| 14 | Camp answers: tapping a team brings its form into view | Pelatnas |
| 17 | The weekly summary shows every column on tablets and small laptops; "Next match" was cut off there | Weekly summary |
| 14 | Nothing is cut off on the narrowest phones (320 px) or when zoomed in: attendance, effort choices, camp calendar | Pelatnas, scrim report |
| 17 | A corrected game moves the score of its report on every page; corrected bans, picks and sides are stored; a report moved to another day or partner takes its games and its daily session along | Scrim reports, all team pages |
| 17 | The PUBG match log refuses impossible values, accepts files from an Indonesian Excel, and counts a match once even when it is sent in twice or is also in the report | PUBG Mobile |
| 17 | Days follow the team's clock (WIB) also before 07:00, and a Sunday session that was not held counts in the week's practice quality | Calendar, draft room, support, weekly summary |
| 17 | OpenDota: clear words when a file is damaged, and the pasted text stays after a refusal | Dota 2 |
| 17 | More than a thousand records: each arrives exactly once | Everywhere |
| 17 | The same game corrected twice (two coaches at once, or a second try without a connection) stays one game; a report form opened before a correction no longer undoes it | Scrim reports |
| 17 | Key moments added later have to fit the score, and show in the report; CS2 rounds on CT have to be possible from the starting side | Model pages, scrim reports |
| 17 | Two phones reading two PUBG matches at once keep both; our own line in the lobby list never becomes a rival | PUBG Mobile |
| 17 | Draft room: the next game of a series no longer replaces the first when it is imported later | MLBB |
| 14 | While a saved game is being fixed, only "Save the fix" is offered; "Save report" comes back afterwards | Scrim reports |
| 14 | Attendance shows all four choices (present, late, absent, excused) on laptops too; before, "Excused" was cut off. Buttons in the opponent tables fit on a tablet | Schedule and attendance, competitors |
| 14 | What leaves the hub says the same as its pages: the WhatsApp copy after a corrected game, the brief of an earlier week, draws and match wins in the files, the Scrim Log in playing order, the draft book in the opponent card file, visits counted as visits | Copies, files, print |
| 14 | The dashboard download is an Excel file: in a CSV, Excel can read a result such as 2-1 as a date | Main dashboard |
| 14 | A number in an AI text must stand in the facts; the digits inside a record's code no longer count as facts | AI texts |

## Put it live (needs the go-ahead)
Run `20261223120000_event_reviews.sql`, then `20261224010000_day_status.sql`, then merge to `main`.
The models, the offline part and the video links need no database update.

## Open
- Not timed with a person: taps are counted by a test (`tests/quick_game.test.js`), seconds are not.
- Step 15: more Dota 2 training data. The public match sites cannot be reached from the build machine.
- Not checked: the live database, real phones.
