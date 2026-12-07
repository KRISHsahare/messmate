# Deploying MESSMATE

One app, two storage options. `lib/db.ts` picks one from the environment, and the
SQL is written once for both (see `lib/schema.sql`).

| Where | Storage | Configuration |
| --- | --- | --- |
| Vercel (or any serverless host) | Postgres | `DATABASE_URL` — nothing else |
| Docker, Render, Fly, Railway | SQLite on a mounted volume | `DATABASE_FILE` |
| Local development, e2e tests | SQLite file in `./data` | none |

No `DATABASE_URL` means SQLite, so the container path keeps working exactly as it
did.

## Vercel (Postgres)

The read-only filesystem is the reason Vercel needs Postgres: a SQLite file cannot
be written there, and `/tmp` is per-instance and thrown away. Everything else is
a normal Next.js deployment.

**1. Create the database.** Vercel dashboard → your project → **Storage** →
**Create** → Postgres (Neon), or bring your own from Neon/Supabase/Prisma Postgres.
Copy the connection string (it starts `postgres://`, and for Neon you want the
**pooled** host).

**2. Import the repo.** Either **Add New → Project** in the dashboard and pick the
GitHub repo, or from your machine:

```bash
npx vercel link      # links this folder to the project
```

Framework is detected as Next.js; leave the build settings alone. The repo's
`engines` field asks for Node 24.x, which Vercel honours.

**3. Set the environment variable** for Production, Preview and Development:

```bash
npx vercel env add DATABASE_URL production
# paste the postgres:// string when prompted, then repeat for preview and development
```

Or paste it in **Settings → Environment Variables**. Nothing else is required: no
volume, no `DATABASE_FILE`, no cron.

**4. Deploy.**

```bash
npx vercel --prod
```

or push to the production branch. The first request applies the schema (it is
idempotent, and guarded by a Postgres advisory lock so concurrent cold starts do
not race) and then serves an empty database — production never seeds demo data.

**5. Create the first admin.** Sign up at `https://<project>.vercel.app/signup` —
setting up your mess on the page that follows makes that account its secretary.
No terminal needed. Or do it from your machine, against the same database:

```bash
DATABASE_URL='postgres://…' npm run bootstrap -- --email you@hostel.edu \
  --mess "Sunrise Hostel Mess" --location "Warje, Pune" --price 62
```

It prints the generated password once. Sign in at `https://<project>.vercel.app/login`
and add students from `/admin/access`. `--force` on that command is the way back in
if you lose the admin password (`npm run access` only works on the SQLite build,
because it opens the file directly).

**6. Check it.**

```bash
curl -s https://<project>.vercel.app/api/health     # {"ok":true}
```

Notes for this path:

* **Sessions** live in the database, so every instance agrees and a redeploy does
  not sign anyone out.
* **Backups** are the provider's job: Neon keeps point-in-time history, and
  `pg_dump "$DATABASE_URL" > messmate-$(date +%F).sql` works from anywhere.
* **Pooling**: the app opens at most 3 connections per instance (`PG_POOL_MAX`).
  Use a pooled connection string for serverless.
* **Scale**: Postgres has multiple writers, so autoscaling is safe here — the
  single-writer rule below applies to SQLite only.

## Three rules before you start (SQLite build)

1. **One instance.** SQLite has a single writer. Run exactly one container, no
   autoscaling, no rolling overlap. The app is fine under real hostel load; it is
   not fine with two processes writing the same file over a network mount.
2. **A volume at `/data`.** A container filesystem is ephemeral — a deploy would
   silently erase a real mess's menus. `DATABASE_FILE` must point inside the
   mounted volume.
3. **No demo passwords.** Production starts with an empty database and you create
   the first admin yourself (below). The documented demo password is development
   only.

## Demo data and passwords

| Where | What happens |
| --- | --- |
| `npm run dev`, `npm test` | Demo dataset seeds automatically with `Messmate@123`, as documented in the README. |
| Production, no env | Nothing is seeded. Empty database, zero accounts. |
| Production, `SEED_DEMO_DATA=1` | Demo content seeds with `MESSMATE_DEMO_PASSWORD` if set, otherwise a generated password printed **once** to the log. `Messmate@123` is never used. |

The decision lives in `lib/demo.ts`, and the login page hides its “use demo
account” buttons in production, so a deployed instance never advertises a fixed
password. `data/` is excluded from the image (`.dockerignore`), so a local demo
database cannot ride along with a deploy either.

## First admin

A fresh deployment needs no command. Open `/signup`, create an account, and the
next page asks which mess you eat at. If the board has no messes yet, that same
page sets one up — whoever creates a mess becomes its secretary and lands in
`/admin`, where the menu, price, feedback, reports and student accounts are
managed. Everyone who signs up afterwards picks that mess from the list.

`npm run bootstrap` does the same from a terminal, for a scripted or repeatable
setup:

```bash
npm run bootstrap -- --email you@hostel.edu --mess "Sunrise Hostel Mess" \
  --location "Warje, Pune" --price 62
```

* Creates the mess (id from a slug of its name) and the admin account.
* `--no-mess` creates only the admin; they pick or set up a mess after signing in.
* Without `--password` it generates one and prints it once — store it now.
* `--force` resets the password of an existing admin instead of refusing.
* `--help` lists every option (name, mess id, address, tagline, price).

On a platform, run it inside the service so it sees the volume, e.g. Render Shell
or `fly ssh console -C "npm run bootstrap -- --email you@hostel.edu"`. Afterwards
sign in at `/login`; `/admin/access` can add students and reset passwords from
there. If you ever lock yourself out, `npm run access -- --email … --password …`
is the operator escape hatch and also needs the volume.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | unset | Postgres connection string. Set = Postgres, unset = SQLite. |
| `PG_POOL_MAX` | `3` | Connections per instance when running on Postgres. |
| `DATABASE_FILE` | `data/messmate.db` | Absolute path to the SQLite file on the volume. |
| `BACKUP_DIR` | folder beside the database | Where nightly copies go. Put it on the volume. |
| `BACKUP_KEEP` | `14` | How many copies to retain. |
| `BACKUP_INTERVAL_HOURS` | `24` | Time between automatic backups. |
| `BACKUP_SCHEDULE` | `on` | Set `off` to disable the in-container loop. |
| `SEED_DEMO_DATA` | unset | `1` seeds demo content into an empty production database (with a generated password). |
| `MESSMATE_DEMO_PASSWORD` | unset | Password for seeded demo accounts, if you insist on choosing it. |
| `RESTORE_ON_BOOT` | unset | Restore this backup file before the server opens the database (see the restore drill). Runs once per path. |
| `PORT` | `3000` | Port `next start` binds to. |

`NODE_ENV=production` is set in the image.

## Try the image locally (verified)

```bash
docker build -t messmate:local .            # ~3.5 min, 1.05 GB image
docker volume create messmate-data
docker run -d --name messmate -p 127.0.0.1:3000:3000 \
  -e BACKUP_FIRST_DELAY_MS=15000 -v messmate-data:/data messmate:local

curl -s http://127.0.0.1:3000/api/health    # {"ok":true}, no accounts yet
docker exec messmate npm run bootstrap -- --email you@hostel.edu
# [bootstrap] Done. database: /data/messmate.db ...
docker logs messmate | grep backup
# [backup] /data/backups/messmate-….db 160 KB · 1 accounts · 1 messes · integrity ok · 1 kept
```

Stopping and re-running with the same `-v messmate-data:/data` keeps the mess,
the accounts and the backups — that is the whole point of the mount. `docker rm`
the container freely; `docker volume rm` is what deletes the data.

## Render (recommended for this build)

`render.yaml` declares a Docker web service on the **starter** plan (Render's free
plan has no disks), a 1 GB disk at `/data`, `DATABASE_FILE=/data/messmate.db`,
and the health check at `/api/health`.

1. Push the repo to GitHub, then Render → **New → Blueprint** → pick the repo.
2. Apply. First build takes a few minutes; `next build` runs inside the image.
3. When the service is live, open the URL and sign up; setting up your mess on the
   next page makes you its secretary. To create the admin from a shell instead,
   run the bootstrap command above in **Shell**.
4. Visit the URL, sign in, publish a menu, and confirm `/api/health` returns
   `{"ok":true}`.

`autoDeploy` is on: every push to the deployed branch rebuilds. The disk survives
deploys; the container does not.

## Fly.io

```bash
fly launch --no-deploy --copy-config --name messmate
fly volumes create messmate_data --size 1 --region bom
fly deploy
fly ssh console -C "npm run bootstrap -- --email you@hostel.edu"
```

`fly.toml` mounts the volume at `/data`, keeps one machine running and disables
scale-to-zero so the backup loop keeps its schedule.

## Railway

Deploy from the Dockerfile, add a volume mounted at `/data`, set
`DATABASE_FILE=/data/messmate.db`, keep replicas at 1, then run the bootstrap with
`railway run npm run bootstrap -- --email you@hostel.edu`.

## Backups

The image starts `scripts/backup-loop.mjs` next to the server. It waits 60
seconds, then every 24 hours:

1. `VACUUM INTO` the live database — safe while the app is writing, and a
   consistent snapshot rather than a raw file copy.
2. Reopens the copy and runs `PRAGMA integrity_check`, logging the account and
   mess counts.
3. Prunes copies beyond `BACKUP_KEEP`.

Manual run / extra copy before an upgrade:

```bash
npm run backup
DATABASE_FILE=/data/messmate.db BACKUP_DIR=/data/backups npm run backup
```

Files are named `messmate-<ISO timestamp>.db`.

### Restore drill (run in the image before real users)

Two rules, both confirmed in the container:

* **Never swap the file under a running server.** Done in place with the app up,
the restored file sat on disk with the admin account and `integrity_check` said
`ok`, yet sign-in still failed — the live process kept its old view until it was
restarted, and anything it wrote in between went into the restored file.
* **Delete `-wal` and `-shm`.** The live database was 4 KB while its write-ahead
log held 317 KB, so a copy of the main file alone is an empty database.

A stopped container has no shell, so the file work happens in a one-off container
that mounts the same volume:

```bash
docker stop messmate
docker run --rm -v messmate-data:/data --entrypoint sh messmate:local -c '
  set -e
  cp /data/messmate.db /data/messmate.db.broken-$(date +%s)
  rm -f /data/messmate.db-wal /data/messmate.db-shm
  cp /data/backups/messmate-2026-12-07T18-53-39-922Z.db /data/messmate.db
  ls -l /data'
docker start messmate
curl -s http://127.0.0.1:3000/api/health          # {"ok":true}
```

Then sign in with the admin account as it was when the backup was taken. In the
test that broke the database first (zero accounts), this brought the account and
its mess back and `/admin` opened again.

On Fly, stop the machine, make the same three moves in a one-off machine with the
volume attached (`fly machine run messmate:local --app messmate --volume
<volume-id>:/data --rm sh -c '…'`), then start the original machine.

Render is the awkward one: its shell only exists inside the running service, so
use the boot hook instead. Set `RESTORE_ON_BOOT` to the backup path and redeploy:

```
RESTORE_ON_BOOT=/data/backups/messmate-2026-12-07T18-53-39-922Z.db
```

The entrypoint restores before `next start` opens the database, keeps the current
file as `messmate.db.before-restore-<timestamp>`, and refuses a backup that fails
`integrity_check` (the container exits instead of serving a bad file). Logs read
`[restore] kept the previous database at …`, `[restore] restored … (1 messes)`.
Unset the variable afterwards: a marker (`/data/messmate.db.last-restore`) stops
a second restore from the same file, even if the variable is left set. Delete
the marker to replay that same backup deliberately.

### Off-box copies

A backup on the same disk survives a bad deploy, not a lost disk. Copy the folder
elsewhere on a schedule (your laptop, `rclone`, `aws s3 cp`) — for example:

```bash
rsync -av user@host:/data/backups/ ./messmate-backups/
```

## Health and logs

* `GET /api/health` → `200 {"ok":true}` when the database opens, `503` when it
  cannot. Point the platform's health check at it, not at `/`.
* The container logs the backup results, and — only for a production demo seed —
  the generated demo password, once.
* If the backup loop dies, the app keeps serving and the failures stop appearing
  in the logs; alert on a missing `[backup]` line per day.

## Updating and rolling back

Deploys replace the container and keep the volume. The schema is applied with
`CREATE TABLE IF NOT EXISTS` on every boot, so it is **additive only**: a new
column or table needs a deliberate migration (there is no migration runner yet —
write one before the first schema change on live data). To roll back, redeploy the
previous image; the database is not rolled back with it, which is why the backup
before an upgrade matters.

## Known limits of this setup

* Single writer, one instance, no read replicas.
* No automatic schema migrations.
* Backups are local to the volume until you copy them off.
* No email provider: password recovery is admin-driven (`/admin/access`) or the
  owner script.
