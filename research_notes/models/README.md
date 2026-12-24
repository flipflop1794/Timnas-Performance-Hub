# What the seven models start from, and how each number was made

The models (`src/core/game_model.js`) start from the numbers in `src/core/model_world.js` and move with our own games. This
folder holds what those numbers were made from. `tests/model_world.test.js` compares the two, so they cannot drift apart.

| Game | Kind | Made from | Repeat it |
|---|---|---|---|
| CS2, CS2 Women | Trained | 673 maps (18,046 rounds) of 11 CS:GO LAN events, July 2021 to May 2022, ESTA dataset | `tools/models/train_cs.py` → `cs2_esta.json` |
| MLBB, MLBB Women | Champion level trained, weights assumed | Season totals of the nine teams of MPL ID Season 18, 215 games | `mpl_id_s18.csv` and the test |
| PUBG Mobile | Published | Final table of PMGC 2026, 16 teams, 19 matches | `pmgc_2026_finals.csv` and the test |
| Dota 2 | Published, deaths trained | The International 2026 (two articles), 743 public games of our players (`data/dota/ina_pro_matches.csv`) | the test |
| eFootball | Borrowed from football | CIES Football Observatory, Sky Sports | links in `model_world.js` |

## The CS2 exam
The model was trained eleven times, each time without one event, and then called the maps of that event from three things:
who won each pistol round and the share of first kills. It named the winner in 78% of 673 maps; the first pistol alone gets
61%. When it said 92%, that side won 93% of the time; when it said 29%, 31%.

## Is the advice right?
For a real team nobody knows the right answer. So `tools/models/advice_check.mjs` makes up 2,000 teams per game for which it
is known: how often they get each point, and what each point is really worth in their games, drawn as widely as the model
itself is unsure. They play; the model sees only the games and says what to practise first; then the truth is opened. In how
many of 100 was the first advice after 30 games one of the two best things to practise?

| Game | The model | Widest gap by eye | Always the advice for an average team | Drawn at random |
|---|---|---|---|---|
| MLBB | 83 | 72 | 73 | 50 |
| MLBB Women | 82 | 70 | 69 | 50 |
| Dota 2 | 81 | 71 | 65 | 40 |
| CS2 | 98 | 29 | 98 | 29 |
| CS2 Women | 97 | 29 | 98 | 29 |
| PUBG Mobile | 98 | 74 | 100 | 29 |
| eFootball | 99 | 99 | 89 | 33 |

What it taught us, and what was changed because of it:
- **The first version chased luck.** After ten maps its first advice for CS2 was the best one for 47 of 100 teams, and
  simply giving everybody the same advice did better (73). Teams differ far less than a handful of games suggests. Every
  point now knows how many games an average team counts for (`trust` in `model_world.js`), taken from how far real teams lie
  apart, and the same check gives 69.
- **In CS and PUBG Mobile the general advice is hard to beat**: rounds on the T side, and placement. There the model is worth
  its counting and its follow-up, not a surprising first advice.
- **The CS2 teams of the check were wrong, not only the model.** The professionals' numbers count all rounds, also the three
  of each half that hang on the pistol. The made-up teams used to reach a champion's level in the other nine only, so the
  "right answer" was too low for the CT side. Corrected on 24 December; with every level known the model now brings 99% of
  the possible gain (93% before).
- **What is still missing is now counted over the whole range of the level**, not from its middle. A point counted at a
  champion's level is left out only when it is not probably luck (`PROOF` in `game_model.js`). After ten games this helps
  most: CS2 98 instead of 95, PUBG Mobile 99 instead of 95.
- **The widest gap by eye misleads most in CS2**, because pistol rounds are few and swing widely.
- The check is as good as its made-up teams. It says nothing about whether the starting weights are right for our teams.

## What to keep in mind
- **CS:GO is not CS2.** Halves had 15 rounds, now 12, and money works a little differently. One page about CS2 maps of 2026
  (esportsodds.gg/learn/cs2-pistol-rounds, not confirmed elsewhere) gives 59.5% for the first pistol (here 61.4%) and 68% for
  both (here 68%). The women's team starts from the same
  numbers with a wider range, because no comparable data of women's events was found.
- **A season total is not a game.** The MPL ID table shows which teams took more lords and died less over a season. It cannot
  show what the first lord is worth in one game: no public count of that was found, for the turtle neither. Those weights are
  starting guesses with a wide range, and the first 25 scrim games with key moments weigh as much as they do.
- **"Goes with" is not "causes".** Teams that are ahead take Roshan, lord and Tormentor. Each moment is therefore judged after
  the ones before it, and deaths are shown as a sign, never as a gain from practice.
- **Not found at all:** public match data for eFootball; how much a contested landing or a late rotation costs in PUBG Mobile;
  round data of women's CS2.
