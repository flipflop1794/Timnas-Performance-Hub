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
