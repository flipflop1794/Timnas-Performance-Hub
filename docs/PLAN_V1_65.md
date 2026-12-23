# Plan for V1.65: seven models that learn how each game is won

Asked for on 23 December 2026: "7 different games with 7 different AI training models, learning what every game needs to
be done in order to be a world champion. Learning how to win inside the games, identifying patterns from the enemy,
identifying patterns from the internal, so it can improve the quality of the practice."

The block runs from 23 December 21:30 WIB to 24 December 09:30 WIB. This work goes before steps 11 to 13 of
[PLAN_V1_64.md](PLAN_V1_64.md).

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
| 8 | Polish round over every page touched; release note | Full test run, accessibility and layout checks clean |
| Last | More training data from the open match databases, if the owner allows those sites for this session | Dota 2, MLBB and PUBG Mobile move from assumption to trained |
