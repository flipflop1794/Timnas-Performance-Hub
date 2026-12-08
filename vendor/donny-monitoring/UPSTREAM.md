# Coach Donny's Athlete Readiness System (vendored)

- **Author and owner:** Dr. Donny Ardy Kusuma, M.Kes. (Assistant Coach 1, sport scientist, Timnas Esports).
- **Source:** https://github.com/donnyakusuma/ESPORTSINDONESIAMONITORING
- **Version taken:** `main` @ `795102e` (8 Dec 2026). His last code change before that commit: `6d7dd16` (26 Nov 2026,
  "Hapus tulisan mode prototipe dari halaman Integrasi Device dan form atlet"); the commits after it only save data.
  First taken at `56d88c28` (6 Nov 2026, hub V1.15); refreshed in hub V1.62.
- **Permission:** Coach Donny agreed to his code being used inside the Timnas Performance Hub (confirmed by Aufa Bassam,
  8 Nov 2026), and asked for his device integration in the hub (WhatsApp, 23 Nov 2026). The repository has no licence
  file; all rights stay with Coach Donny. Do not reuse this folder outside the hub without asking him.

## Rule: this folder is his code, unchanged

Nothing in this folder is edited by the hub. Everything that connects it to the hub lives in `src/readiness/donny/`
(storage in the hub database, hub sign-in, mounting his screens, his athlete panel fed by the hub's Whoop data).

## Taken, and left out

Taken: `src/`, `tests/`, `web/src/` (except `web/src/data/`), `web/public/`, `README.md`.

Left out on purpose:
- **Athlete data:** his `data/` folder (WHOOP and Garmin records and encrypted logins of real athletes) and
  `web/src/data/` (a WHOOP snapshot of one athlete and a Garmin export). Health data does not belong in code; the hub
  gets the same numbers from WHOOP itself, into closed database tables.
- **His local servers and the scripts that save data into Git:** `servers/`, `web/garmin-server.ts`, `scripts/`. The
  hub's `whoop` server function (V1.51, V1.62) does the WHOOP part. His Garmin login asks for the athlete's Garmin
  password through an unofficial library, so it is not used.
- **package.json:** kept at the V1.15 copy. His only additions are the `garmin-connect` library and a `simpan-data`
  script, both for the parts above.

Not used inside the hub (they stay in the folder unchanged, but are never bundled): his `web/src/main.tsx`, `App.tsx`,
`dashboard.tsx`, `whoopApi.ts`, `garminLive.ts`, `KartuWhoop.tsx`, `pages/about.tsx` and `pages/integrasi.tsx` (his
stand-alone shell, demo sign-in, and clients for the servers on his own computer). When the hub is built,
`tools/build.mjs` swaps `pages/integrasi.tsx` for `src/readiness/donny/integrasi_hub.tsx` and stops with an error if any
of his screens imports `data/`, `whoopApi`, `garminLive` or `dashboard`.

His team list (`web/src/demo.ts`) has a sample group since this version, "GTA IV (sampel)" (himself and one athlete).
His own screens show it; the hub's national-team board leaves any "(sampel)" group out (`src/readiness/donnyProvider.js`).

## To take his next version

```bash
git clone --depth 1 https://github.com/donnyakusuma/ESPORTSINDONESIAMONITORING /tmp/donny
rm -rf vendor/donny-monitoring/{src,tests,web/src,web/public}
cp -R /tmp/donny/{src,tests} vendor/donny-monitoring/ && cp -R /tmp/donny/web/{src,public} vendor/donny-monitoring/web/
rm -rf vendor/donny-monitoring/web/src/data        # athlete data: never copied
cp /tmp/donny/README.md vendor/donny-monitoring/
# update the commit above, then: npm test   (builds the hub, runs his tests too, and checks the bundle)
```
