# Hub V1.64: the first nine features of the roadmap, and every page looked at twice (23 Dec 2026)

**The owner's ask (22 Dec):** keep polishing the hub for eighteen hours, with a plan. The plan was the roadmap of V1.63:
the features that pass the most checks came first.

## New, by check of [MILESTONES.md](MILESTONES.md)

| Check | What it is | Where |
|---|---|---|
| 20 | **Event review:** how it ended, what worked, what changes with a name and a day. Starts from the public result and the team's own reports. WEC 2026 is prepared for every team | Tournament → Event review |
| 6 | **"Roster is right":** one tap every 30 days, or a change that the Head Coach, an admin or Coach Donny applies with one tap | Under every squad |
| 12 | **Minutes and effort:** two optional taps at the end of the scrim report. Load by day, by week, in the downloads and next to the camp plan's target | Scrim report, Trends |
| 7, 13, 19 | **The week of a team:** reports against four a week, what is still open, one message per team for WhatsApp. It counts records and names no one | My day, Scrim reports |
| 2 | **Backups that prove themselves:** each night's copy is restored and every row compared. One command brings a copy into a new project | Users & access, `tools/backup.mjs` |
| 19 | **Weekly summary on one A4 page:** one sentence, seven teams, what needs attention, what comes next | Weekly summary |
| 18 | **A faster first visit:** the sign-in page first, the hub while a person signs in, heavy parts when they are opened | Everywhere |
| 1, 5 | **Season calendar the staff can change:** events, dates with a public link, results, and which of the 13 SEA Games events Indonesia enters | Tournament → Season calendar |
| 5 | **Seven more SEA Games titles:** Honor of Kings men and women, PUBG PC, Gran Turismo 7, E-Racing, Identity V, Arena of Valor. They appear once the calendar says that Indonesia enters | Menu |
| 15 | **Opponents of every event:** notes, videos, matches and cards follow the nations of the calendar, not only WEC 2026 | Tournament → Scouting |

## Polish
- **One language per page.** Indonesian on every page, button and message, the scanner included. Tests name any text
  that is missing.
- **Phones.** Every page of every account measured at three widths: from 92 layout findings to 7, none of them squeezed,
  overlapping or wider than the screen. Buttons, tabs and ticks are at least 40 px high.
- **Keyboard and screen readers.** axe-core on 1,008 page views: from seven kinds of findings to one harmless one inside
  Coach Donny's own screens.
- **Draft Room** with the heroes' portraits.
- **Fewer surprises.** A page opens at its beginning; going back returns to where one was; a message stays readable when
  the saved record comes back; times are in WIB and a day changes at midnight in Jakarta.

## Speed (simulated on a slow phone, 23 Dec)

| | Before | V1.64 |
|---|---|---|
| Sign-in page, slow 4G | 4.2 s | 1.0 s |
| Sign-in page, 4G | 1.1 s | 0.6 s |
| Hub after signing in, nothing on the device yet, slow 4G | 5.4 s | 3.9 s |
| Hub after signing in, nothing on the device yet, 4G | 2.4 s | 1.6 s |

## Put it live (needs the go-ahead)
1. Supabase → SQL Editor: run `supabase/migrations/20261223120000_event_reviews.sql`. It adds tables and seven titles and
   changes no record. Without it the event review, the roster button, the season calendar and the list of proven backups
   stay switched off and say so.
2. Merge to `main`. Vercel deploys by itself.
3. The backup job needs its two secrets once: [DEPLOY.md](DEPLOY.md), part 4.

No server function changes. To undo it: DEPLOY.md, part 5. The database update can stay.

## Not checked
- The website against the live database; the tests use a stand-in, the access rules a local Postgres.
- Real phones. The screens were checked in Chromium at 360, 390, 820, 1366 and 1440 px, light and dark, in both languages.
- A restore into a new Supabase project. The drill ran on a local Postgres 17 with 36,648 made-up rows.

## Tests
New since V1.63, among others: event reviews, roster checks, load, the week of a team, the backup tool against a real
Postgres, the export list, the printed page, download sizes, the season calendar, opponents per event, the seven titles, and
one Indonesian version for every text and message.
