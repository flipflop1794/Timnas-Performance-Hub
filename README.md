# Timnas Performance Hub

Coaching hub for Indonesia's national esports teams, built for IESF WEC 2026 and following the season calendar
since then (next: FIFAe Finals in January, SEA Games in September 2027): seven title hubs (Dota 2, PUBG Mobile, MLBB, MLBB Women, eFootball, CS2, CS2 Women), daily scrim reports,
coaching objectives with review and approval, scouting and opponent cards, match-day runbooks, player plans,
weekly brief, readiness preview, English / Bahasa Indonesia.

- **Website** (V1.11): Supabase (login, Postgres with Row Level Security, realtime) + Vercel. See `docs/DEPLOY.md`.
- **Architecture:** `docs/ARCHITECTURE.md`. **Limitations and backlog:** `docs/KNOWN_LIMITATIONS.md`.
- **Where it stands and what to build next:** `docs/MILESTONES.md` (20 checks, made from `src/core/milestones.js`).
- Release notes per version: `docs/HUB_V1_*.md`.

## Develop

```
npm ci
npm test                 # all tests; database tests need Postgres (DATABASE_URL), skipped if none
npm run typecheck
npm run build            # dist/hub.html — Claude artifact version
SUPABASE_URL=… SUPABASE_ANON_KEY=… npm run build:web   # dist-web/ — website
```

Secrets never go in the repository. The website needs only the public anon key; the build refuses a service key.
