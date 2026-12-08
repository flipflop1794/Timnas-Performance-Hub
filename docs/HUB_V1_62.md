# Hub V1.62: Coach Donny's latest system inside the hub (8 Dec 2026)

**The owner's ask (8 Dec):** take Coach Donny's repository into the hub's repository and integrate it with the hub.

## What changed
- **His code, refreshed:** `vendor/donny-monitoring` now holds his latest version (his repo at `795102e`, 8 Dec; last
  code change 26 Nov), still unchanged. His check-in, scoring and team board code was the same as the V1.15 copy;
  what is new is his screens: the WHOOP + Garmin athlete panel, his Esports indices (IKB, IBMS), his list of terms
  (kamus istilah v0.2.0) and his device page.
- **"Panel atlet" (Athlete panel):** on Performance → Support staff (Tim pendukung) → **Kesiapan pagi · Whoop**, tap a connected
  athlete, then **Panel atlet**. It opens Coach Donny's own panel (his screen and formulas) from that athlete's Whoop
  data in the hub:
  - readiness to play (IKB) over a year and for the chosen day, with how it is calculated
  - sleep, heart rate, HRV, recovery, strain, a 7-day strip you can move back through the year
  - activities (Whoop workouts)
  - his list of terms at the bottom: every name, unit, definition and caveat the panel uses
  - his session load index (IBMS) is there too, but it needs a session log (start and end time, sRPE, mental fatigue
    1–7) that neither the hub nor his app collects yet, so it says "Belum ada log sesi", as in his own app.
  - the IKB on the Whoop row (the hub's copy of his formula) and the IKB in his panel come from the same Whoop data
    and agree, nearly always to 0.1 and always within half a point (the hub stores Whoop's numbers slightly rounded).
  - opening it with a full year takes a couple of seconds on a laptop (his calculation runs once per opening, under
    the loading note); longer on a phone.
- **A year of history:** when an athlete connects, the hub pulls the last 30 days at once (so their line fills), then a
  year back in the background, as Coach Donny's own server does. If that is cut short, the 3-hourly pull finishes it
  (one athlete per run, to stay inside Whoop's 100 requests a minute). When Whoop says "too many requests", the hub
  waits as Whoop asks and carries on.
- **Workouts:** the Whoop login now also asks for workouts (his panel lists them as activities, and his IBMS reads their
  heart rate). His Whoop app already asks for this permission.
- **His device page inside his system** (Coach Donny's system → Integrasi Device) now points to the hub's Whoop panel.
  His own page talks to the servers on his computer, so the hub swaps it out when it builds (his file is not edited).
- **His sample group stays in his system:** his latest team list adds "GTA IV (sampel)" (himself and one athlete, for
  his own tests). His screens show it; the hub's Athlete readiness board (Hub view) leaves any "(sampel)" group out, so
  it still counts the 30 national-team athletes.

## Who sees what
- **Coach Donny, the Head Coach, admins:** the athlete panel, as above. The records come from the `whoop` server
  function only, and only to them.
- **A title's coaches:** unchanged from V1.51 (recovery and sleep in My team). No athlete panel; the server refuses them.
- **Disconnect (Putuskan)** now also deletes the athlete's Whoop records.

## Left out on purpose
- **Athletes' data in Git:** his repository saves real athletes' WHOOP and Garmin records and their encrypted logins in
  `data/`, plus a WHOOP snapshot of one athlete in `web/src/data/`. None of it is copied. The hub gets the same numbers
  from WHOOP itself, into closed database tables. (His repository is public: worth telling him.)
- **His Garmin login:** it asks for the athlete's Garmin password through an unofficial library. Garmin waits for
  Garmin's official developer access; his `servers/garmin-esport` has a start on that route.
- **His local servers and "save data to Git" scripts:** the hub's `whoop` server function does that job.

## Put it live (needs the go-ahead)
Nothing is live yet, including V1.51's Whoop part.
1. **Database:** `supabase/migrations/20261205120000_wearables.sql` (V1.51) and
   `supabase/migrations/20261208120000_wearables_history.sql` (V1.62: the records table, closed like the others, and
   the history flag).
2. **Server function `whoop`:** deploy with the platform's sign-in check off, as in V1.51.
3. **Website:** merge to `main`.
4. **Coach Donny, once:** paste his Whoop app's Client ID and Secret, add the Redirect URL to his Whoop app, then send
   each athlete their link. Athletes connected to his own server connect again through the hub link (one tap).

## Tests
- `tests/whoop_handler.test.js`: 30 days at once and a year in the background; records kept as Whoop sends them (a
  recovery keyed by its sleep, as in his server); records for readers only; one history per 3-hourly run; waiting
  when Whoop says "too many requests"; an old login without workout permission still syncs; disconnect deletes records.
- `tests/web/whoop_web.test.js`: Coach Donny opens "Panel atlet" and sees his IKB, IBMS and list of terms; the panel
  survives the hub's redraws; Close removes it; a title's coach never gets the button.
- `tests/donny_v162.test.js`: the built hub contains his panel and the hub's device page, and none of his athlete data
  or local-server addresses; on the same Whoop records (gaps, naps, unscored nights, three time zones) the row's IKB
  matches his panel's, so a change to his formula in a later version shows up as a failing test.
- `tests/donny_provider.test.js`, `tests/readiness_preview.test.js`: his sample group is not on the hub board, trend
  or alerts; the board still counts 30 athletes.
- His own tests (`npm run test:donny`) run as before.
