# Deploying the Timnas Performance Hub (GitHub → Supabase → Vercel)

Time needed: about 30 minutes, once. Nobody ever needs to paste a password or secret key into a chat:
the two values Vercel needs (project URL, anon key) are public by design, and access is enforced by the database.

## 1. Supabase (database + login)

1. supabase.com → New project. Name `timnas-hub`, region **Southeast Asia (Singapore)**, Free plan.
   Generate the database password and keep it in your password manager.
2. **SQL Editor → New query**: paste the whole of `supabase/migrations/20261105120000_core.sql` → Run.
   Then the same for `supabase/migrations/20261105120100_reference_data.sql`.
   (Or, with the Supabase CLI on your own machine: `supabase link` then `supabase db push`.)
3. **Authentication → Sign In / Providers → Email**: keep Email enabled; turn **"Allow new users to sign up" OFF** (invite-only).
4. **Authentication → URL Configuration**: Site URL = your Vercel URL (step 2.4), and add it under Redirect URLs.
5. **Authentication → Users → Invite user**: invite yourself. Open the email, follow the link: the hub asks you to set a password.
6. **SQL Editor**: open `supabase/bootstrap_admin.sql`, replace the email with yours, Run. You are now admin
   (and linked to Aufa's staff routing, assigned Dota 2 and MLBB).
7. **Project Settings → API**: copy the **Project URL** and the **anon / publishable key** for Vercel.
   Never use the `service_role` / secret key anywhere in the website (the build refuses it).

## 2. Vercel (website)

1. vercel.com → Add New → Project → import `Timnas-Performance-Hub` from GitHub. Framework: Other (vercel.json sets everything).
2. Environment Variables (Production and Preview): `SUPABASE_URL` = Project URL, `SUPABASE_ANON_KEY` = anon key.
3. Deploy. Every push to `main` deploys production; every other branch or pull request gets its own preview URL (staging).
4. Copy the production URL into Supabase step 1.4.

Plan note: Vercel Hobby (free) is for non-commercial use. If PB ESI counts as commercial use, switch to Pro, or host
`dist-web/` on Cloudflare Pages (free; build command `npm run build:web`, output `dist-web`, same two variables;
copy the headers from vercel.json into a `_headers` file).

## 3. People and access

- Invite each person (Supabase → Authentication → Users → Invite user). They set their own password from the email.
- In the hub, **Staff → Users & access** (admins only): tick roles and assigned titles, set "Staff routing" for Fayad and Donny.

| Role | Reads | Writes | Approves proposals | Wellbeing |
|---|---|---|---|---|
| Admin | all titles | all titles | all | yes |
| Head Coach (Fayad) | all titles | all titles | all | no (until decided) |
| Assistant coach (Aufa, Donny) | all titles | assigned titles | assigned titles | no |
| Readiness owner (Donny) | — | — | — | yes |
| Title coach / analyst | assigned titles | assigned titles | no | no |

Wellbeing stays limited to the readiness owner and admins until the Head Coach decides otherwise (decision log).

Email limits: Supabase's built-in email sends only a few emails per hour. For many invites or password resets, either
invite in small batches, or set up custom SMTP (Authentication → Emails → SMTP, e.g. a free Resend account).
Alternative without email: Authentication → Users → Add user → Create new user (auto-confirm) with a temporary password
given to the person in person; they change it after signing in (Forgot password).

## 4. Backups and recovery

**Every night** (`.github/workflows/backup.yml`, 02:00 WIB) a job copies the database, encrypts the copy and keeps it at
GitHub for 30 days. Then it opens that copy again, restores it into an empty database and compares every row. Only when all
rows are the same does it write one line into `backup_checks`. Admins see the last 14 nights under **Staff → Users &
access**, and on **My day** when a night is missing.

**Set it up once**

1. GitHub → Settings → Secrets and variables → Actions:
   - `SUPABASE_DB_URL`: Supabase → Connect → Session pooler, the whole string, with the database password in place of
     `[YOUR-PASSWORD]`. (Forgotten it? Supabase → Project Settings → Database → Reset database password. The hub does not
     use this password, so nothing else changes.)
   - `BACKUP_PASSPHRASE`: at least 20 random characters. Keep it in a password manager too: without it no copy opens.
2. Actions → Nightly database backup → Run workflow. Green means copied, restored and compared. A red run says in one line
   what is wrong.
3. The hub shows the result after the V1.64 database update (`20261223120000_event_reviews.sql`).

GitHub switches a scheduled job off after 60 days without a commit in a public repository. The warning in the hub covers that
too: press **Enable workflow** on the Actions page.

**Restore into a new project**

1. Actions → the last green run → download `hub-backup` and unzip it.
2. Create the new Supabase project and copy its Session pooler string.
3. In a checkout of this repository, with Node 22, `gpg`, and `psql` 17 (or Docker: add `PG_IMAGE=postgres:17`):

   ```bash
   TARGET_DB='postgresql://…' BACKUP_PASSPHRASE='…' node tools/backup.mjs restore hub-backup-….tgz.gpg
   ```

   It runs the database updates, loads accounts and records, and compares every row. It refuses a project that already has
   accounts.
4. Deploy the server functions and set their secrets again (docs/HUB_V1_13.md, steps 2–3; docs/HUB_V1_51.md, step 2 for Whoop).
5. Vercel → Environment Variables: the new `SUPABASE_URL` and `SUPABASE_ANON_KEY`, then redeploy.

Drill, 23 December 2026: 36,648 made-up rows in 55 tables, Postgres 17. Copied in 2 seconds, restored and compared in 8.

**Not in a backup:** the screenshot files (the games read from them are in it), the secrets of the server functions, and the
settings made in the Supabase and Vercel dashboards.

**By hand:** Staff → Users & access → Export all data (JSON). Contains wellbeing data: store it securely.

Free projects pause after about a week without use: open the hub (or the Supabase dashboard) at least weekly.

## 5. Rollback

- **Website:** Vercel → Deployments → pick the last good one → "Promote to Production" (instant). Or `git revert` and push.
- **Database:** migrations are additive. To undo a later migration, write a new one that reverses it; never edit an applied file.
  For data mistakes: the `audit_log` table (admins) holds every change with the previous row.

## 6. Release checklist (smoke test)

1. Production URL loads the sign-in page; unknown visitors see nothing else.
2. A title coach signs in on a phone, files a scrim report, signs out, signs in again: the report is there.
3. Fayad (another account, another device) sees the report without reloading.
4. A coach of another title does not see it and cannot file for that title.
5. Fayad opening Performance → Wellbeing check sees "Restricted"; Donny sees the page.
6. All seven title sections open. EN | ID switch works.
7. GitHub → Actions: CI green on the deployed commit. Staff → Users & access: last night's backup is proven.
