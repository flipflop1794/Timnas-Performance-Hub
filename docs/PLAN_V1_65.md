# Plan for V1.65: seven models that learn how each game is won

Asked for on 23 December 2026: "7 different games with 7 different AI training models, learning what every game needs to
be done in order to be a world champion. Learning how to win inside the games, identifying patterns from the enemy,
identifying patterns from the internal, so it can improve the quality of the practice."

Then, in the night to 24 December: "Do 12 hours execution to polish the game and send me 20 pages". So the work has two
parts: the models (steps 1 to 7), and twelve hours of polish that start with the models' own weak point and then take up
the open checks of [MILESTONES.md](MILESTONES.md) (steps 8 to 16, 24 December 01:47 to 13:47 WIB).

## What a model is here
One learning model per team, each built for its own game:

| Team | How its model thinks | What it starts from |
|---|---|---|
| CS2 | Round engine: opening kills, man advantage and pistols decide rounds, rounds decide the map | Trained on 673 LAN maps (18,046 rounds) |
| CS2 Women | The same engine with its own numbers | Starts from the CS2 numbers, trusts them less |
| MLBB | Objective chain: turtle, turret, gold at 8:00, lord, win | 215 games of MPL ID Season 18 (season totals), M7 |
| MLBB Women | The same chain with its own numbers | Starts from the MLBB numbers, trusts them less |
| Dota 2 | Timeline: lanes, first tower, gold at 20:00, Tormentor, Roshan | The International 2026, 743 public matches of our players |
| PUBG Mobile | Points engine: placement and eliminations per match, and what they come from | The final table of PMGC 2026 |
| eFootball | Goal engine: goals for and against, first goal, the last fifteen minutes | Published football statistics, marked as borrowed |

Every model learns again each time a report is saved, in the browser, from the hub's own records. Nothing new is
stored about athletes and no database update is needed.

## Rules
1. **Every number says where it comes from:** trained by us on match data, published by somebody else, or a starting
   assumption. An assumption is shown as one and gives way first when our own games arrive.
2. **The model takes its own exam.** It calls each game before it learns from it, and the page shows how often it was right
   next to what a coin or the simplest rule gets.
3. **"Goes with", not "causes".** What happens late in a game is often a sign of winning, not the reason.
4. **Few taps.** At most five optional taps per game. A report without them is still a full report.
5. The same rules as V1.64: each step finished, tested and saved on the branch; Indonesian and English; 360 px phone to
   desktop, light and dark, keyboard; nothing goes live without the owner's go.

## The steps

| Step | What | Done when |
|---|---|---|
| 1 | What the world already knows, per game: what wins, and the level of a champion, with sources | Each number has a source and a kind; the CS2 training can be repeated from its script |
| 2 | The learning engine | Given made-up games whose truth is known, it finds that truth; with few games it says it is not sure |
| 3 | Key moments: at most five taps per game, for our scrims and for an opponent's match | Under fifteen seconds per game on a phone; also possible later, without opening the report |
| 4 | A page "Model AI" per team: what wins, how far we are from a champion, our patterns, what to practise first, how sure it is | A coach can name the first thing to practise within a minute |
| 5 | Opponents: how they usually win and lose, what they pick, ban or play, and how often that came true | Shown on the opponent card and on match day |
| 6 | Practice from the model: drills per weakness, one tap into the plan, and whether it worked | A drill can be added in one tap; after enough games the page says worked, not yet or too early |
| 7 | All seven on one page for the Head Coach; My day, the AI coach and the weekly summary use the models | |

## The twelve hours

The order follows one question: what helps a coach most the next time they open the hub? A step that needs a database
update stays switched off until the update is there, and says so.

| Step | What | Check | Done when |
|---|---|---|---|
| 8 | Careful with few games: a model may not change its mind because of three good scrims | | Its first advice is tested on 2,000 made-up teams per game whose real weakness is known, and the result is on the page |
| 9 | The model pages, polished: phone, dark, both languages, keyboard, contrast, nothing that jumps while loading | 18 | Accessibility and layout checks without a finding |
| 10 | One page per athlete: role, last games, goals, open tasks, and what the last sessions say, for the people allowed to see it | 8 | A coach has one player's picture on one screen of a phone, and nothing about health is on it |
| 11 | Who can train today: one tap per player, seen by the coach, never with a reason | 9 | A team of six is filled in within twenty seconds; no field exists in which a medical detail could be typed |
| 12 | Match day without internet: the hub opens in flight mode with the pages of the match, and sends what was typed afterwards | 17 | Opened, used and synced in a browser with the network switched off |
| 13 | A video link with its minute on every finding and key moment | 13, 15 | One paste; the link opens at the moment |
| 14 | The scrim report timed, and every page once more on a 360 px phone | 18 | A report of three games in under two minutes, counted in taps and seconds |
| 15 | More training data: public Dota 2 matches, if the sites can be reached | | The Dota 2 numbers move from published to trained, or the page still says what they are |
| 16 | Guide texts, release note, version, full test run | | Everything passes and is saved on the branch |
| Last | The report of 20 pages | | Sent before the twelve hours end |

**Status, 24 December 12:30 WIB:** steps 1 to 8 and 10 to 13 are done. Step 14 has begun; the rest of steps 9 and 14, and steps 15 and 16, are open. See [HUB_V1_65.md](HUB_V1_65.md).
