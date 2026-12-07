# MESS MATE

A mess companion for hostel students and the people who run the kitchen: the daily
menu, honest star ratings, written feedback and problem reports — plus an admin
console that turns all of it into numbers.

Built with **Next.js 16 (App Router)**, **React 19**, **Tailwind CSS 4** and
**Recharts**. No external services or credentials are required: in development
the demo dataset is generated locally on first run. A production database starts
empty on purpose — see [Deploying](#deploying).

---

## Run it

```bash
npm install
npm run dev      # http://127.0.0.1:3000
```

Other scripts: `npm run build`, `npm run start`, `npm run typecheck`, `npm test`,
`npm run access` (the owner access console), `npm run bootstrap` (scripted first
admin for a new deployment) and `npm run backup` (on-demand SQLite backup).

Requires Node 20.9+ (tested on Node 24).

### Demo accounts (development only)

Seeded automatically by `npm run dev` and by the test suite. A production build
seeds nothing, and never with the password below — see [Deploying](#deploying).

| Role | Email | Password |
| --- | --- | --- |
| Student (Sunrise) | `aarav@messmate.test` | `Messmate@123` |
| Admin (Sunrise) | `admin@messmate.test` | `Messmate@123` |

Every seeded student uses the same demo password. Other student logins:
`diya@`, `kabir@` (Sunrise), `ishita@`, `rohan@`, `tara@` (Green Valley),
`ananya@`, `vikram@`, `sara@` (Shree Sai), `neha@`, `farhan@`, `aditya@`
(Hilltop) — all `@messmate.test`.

---

## What is in it

| Area | Detail |
| --- | --- |
| Landing page | Hero, live directory preview, student/admin split, how it works |
| Auth | Email + password signup/login/logout, salted **scrypt** hashes, httpOnly session cookie, 8-attempt sign-in lockout, session revocation on password reset |
| `/menu` | Yesterday / today / tomorrow, all three meals, average rating per meal, tap-to-rate stars, tap-a-dish flagging, per-meal comment box |
| `/my-feedback` | Every comment the student has written, with meal, date and rating |
| `/report` | Category + description report form, own report list with status, 3-per-hour rate limit |
| `/notifications` | In-app updates when a report's status changes, with an unread badge in the header |
| `/messes` | Public directory: price, average rating, today's menu preview, search, sort by rating/price/name, compare picker |
| `/messes/[id]` | Today's live menu, price, per-meal rating breakdown with star distribution, recent (initial-only) reviews, upcoming days |
| `/messes/compare` | Two or three messes side by side on price, rating, comments, today's menu |
| `/admin` | Average rating today / this week / this month, feedback total, open reports, 30-day line chart per meal, breakfast-vs-lunch-vs-dinner bar chart, "needs attention" (< 2.5★) flags, most-flagged dishes, audit trail, student password reset |
| `/admin/menu` | Add/edit/publish any date and meal type, hide a meal (ratings kept) and restore it, copy last week's menus into next week, set price per meal |
| `/admin/feedback` | Full feedback table: meal, date, stars, student name and comment — date-range and meal filters, sortable columns, hide/show a comment, CSV export, card layout on phones |
| `/admin/reports` | Inbox with status/category filters, open → in progress → resolved triage, and a banner grouping repeated reports of the same category on the same day |
| `/admin/access` | Every account in the mess with its lockout state, one-click unlock, password reset, and an "add a student" form |

Four seeded messes with distinct price and quality profiles:

| Mess | Area | Price / meal | Rating profile |
| --- | --- | --- | --- |
| Shree Sai Chatralaya | Karve Nagar | ₹75 | ~4.4 |
| Sunrise Hostel Mess | Warje | ₹62 | ~4.4 |
| Green Valley Hostel Mess | Aundh | ₹48 | ~3.4 |
| Hilltop Boys Hostel Mess | Baner | ₹40 | ~2.0 — trips the needs-attention flag |

Thirty days of menus and ratings are seeded behind today, plus a week ahead.

---

## Tests

End-to-end coverage with Playwright. The suite starts its own dev server on
`127.0.0.1:3100` with a separate SQLite database (`data/test-messmate.db`,
deleted before every run), so testing never touches the demo data you browse.

```bash
npm test            # headless, one worker
npx playwright test --ui
```

| Case | What it proves |
| --- | --- |
| Valid student credentials | Redirected to `/menu` for their mess |
| Valid admin credentials | Redirected to `/admin`, dashboard renders |
| Invalid credentials | Error shown, still on `/login`, no session |
| Today's menu | All three meals render with dishes and star controls |
| Rating saved and linked to its meal | A new student's 4★ lands on lunch only, moves lunch's aggregate, survives a reload |
| Feedback visible to admin | The student's comment appears in `/admin/feedback` under their name |
| Report reaches admin | The report shows in `/admin/reports` and stays `resolved` after triage + reload |
| Meal hidden and restored | A hidden meal leaves the student view and comes back with its ratings intact |
| Next week filled from this week | "Copy last week" reports how many meals it filled |
| Comment moderation | A hidden comment disappears from the public mess page but stays in the admin table |
| Report notification | Resolving a report creates an in-app notification for the student who filed it |
| Phone layout | At 390×844 all three meals and their rating controls are reachable |
| Student blocked from `/admin` | `/admin` and `/admin/feedback` redirect them to `/menu` |
| Signed-out visitor | `/menu` redirects to `/login` |

The config launches your installed Chrome (`channel: "chrome"`). On a machine
without it, drop the channel or run `npx playwright install chromium`.

### Getting back in

`/admin/access` lists every account with its failed-attempt count and lets an
admin unlock one, reset a password, or create an account for a student who never
signed up. If the admin account itself is locked out or its password is lost,
run this on the host machine:

```bash
npm run access -- --list                              # who exists, who is locked
npm run access -- --email you@hostel.edu --unlock     # clear the 8-attempt lock
npm run access -- --email you@hostel.edu --password 'NewPass123'  # new password + sign out everywhere
```

### Loading a list of messes

`/join-mess` adds one mess at a time. To fill the public directory from a
spreadsheet, save it as CSV with the columns `name, area, price` and run:

```bash
npm run messes -- --file messes.csv --dry-run   # validate only, nothing written
npm run messes -- --file messes.csv             # insert (Postgres or SQLite)
```

It applies the same rules as the create-mess form — 2–80 character name and
area, ₹1–₹5000 per meal — and refuses a name the directory already has in any
case. One bad row stops the run before anything is written; pass
`--skip-invalid` to load the good rows anyway. Set `DATABASE_URL` (or `--url
'postgres://…'`) to target the deployed database.

---

## How it is put together

```
app/
  page.tsx                    landing page
  login/, signup/             auth screens + forms
  actions/auth.ts             login / signup / logout server actions
  (public)/messes/            directory, detail, compare (public)
  (app)/                      session-guarded shell (header + mobile bottom nav)
    menu/                     daily menu, rating + dish-flag + feedback actions
    my-feedback/              student comment history
    report/                   report form + own reports
    notifications/            in-app updates + mark all read
    admin/                    overview, menu manager, feedback (+ CSV export), reports
components/                   UI, icons, charts, cards, forms
lib/
  db.ts                       SQLite connection, transactions, audit log
  schema.sql                  the schema, shared with the operator scripts
  demo.ts                     when demo data may seed, and with which password
  auth.ts                     session cookie, role guards, password check, lockout
  throttle.ts                 the 8-attempt / 15-minute rule, in one place
  password.ts                 scrypt hashing
  queries.ts                  read layer (ratings, averages, directory, admin metrics)
  metrics.ts                  pure maths: weighted averages, windows, trend, attention
  seed.ts                     demo dataset
  meals.ts, validation.ts     dates, IST helpers, shared rules
tests/e2e/messmate.spec.ts    Playwright end-to-end suite
playwright.config.ts          test server on :3100 + isolated database
scripts/reset-test-data.mjs   clears the test database before a run
scripts/bootstrap-admin.mjs   scripted first mess + admin (the app can do it too)
scripts/backup-db.mjs         online SQLite backup (VACUUM INTO + integrity check)
scripts/backup-loop.mjs       daily backup loop started by the container
scripts/container-entry.mjs   image entrypoint: optional restore, backups, server
scripts/grant-access.mjs      unlock / re-password from the host machine
Dockerfile, render.yaml       single-container deploy with a /data volume
DEPLOY.md                     deployment, backups and the restore drill
data/messmate.db              generated on first run (git-ignored)
```

### Data

There is no database server to configure. With `DATABASE_URL` unset, `lib/db.ts`
opens a SQLite file at `data/messmate.db` using Node's built-in `node:sqlite`,
with WAL journaling and `BEGIN IMMEDIATE` transactions so two students rating at
once cannot lose each other's writes. Set `DATABASE_URL` and the same queries run
on Postgres through `pg` — that is how the app runs on Vercel, where the
filesystem is read-only. The schema (messes, users, sessions, menus, menu_items,
ratings, feedback, reports, dish_flags, audit_log, notifications,
login_failures) is created on first use; an empty database is seeded with the
demo dataset outside production.

The schema itself lives in `lib/schema.sql` and is applied on first use (all
statements are `IF NOT EXISTS`), so the app and the operator scripts share one
description of the database. It is written to be valid in both engines: no
collations, no engine-specific types. On Vercel the file is traced into the
server bundle by `next.config.ts`; in a container `DATABASE_FILE` points at a
file on a mounted volume.

Delete `data/messmate.db` (and any `-wal` / `-shm` files beside it) to start
over. Every query goes through `lib/db.ts`, `lib/queries.ts` and the server
actions — no page talks to a database directly.

### Deploying

Production never seeds the demo accounts: an empty production database stays
empty. The first admin is made in the app — sign up at `/signup`, then set up your
mess on the page that follows, which makes that account its secretary. Everyone
else picks a mess there after signing up. `npm run bootstrap` does the same from a
terminal when you want a scripted setup. The demo password documented above
exists only in development and the test suite (`lib/demo.ts`).

**Vercel** is supported through Postgres: add a Postgres store (Neon), set
`DATABASE_URL`, deploy. Every route is server-rendered, the schema is applied on
the first request, and no volume is needed. Step-by-step in
[DEPLOY.md](DEPLOY.md#vercel-postgres).

`Dockerfile` + `render.yaml` deploy the whole app as one container with a
persistent volume at `/data`, a health check at `/api/health` and a daily backup
loop that writes `VACUUM INTO` copies beside the database. Full instructions,
environment variables, the first-admin command and the restore drill are in
[DEPLOY.md](DEPLOY.md).

### Security notes

- Passwords are stored as `salt:scrypt-hash` and never leave the server; the
  session shape sent to components has only id, name, email, role and mess.
- Sessions are random 32-byte tokens in an httpOnly, sameSite=lax cookie; sign-out
  deletes the row as well as the cookie. A password reset deletes every session
  for that user, so a stolen cookie stops working.
- Sign-in is limited to 8 failed attempts per email per 15 minutes, recorded in
  `login_failures`; a correct password clears the counter. Because scrypt is slow
  on purpose, the limit also protects the server from CPU exhaustion. The rule
  lives in one place (`lib/throttle.ts`) so the action, the access screen and the
  script cannot disagree about what "locked" means.
- Email lookups are case-insensitive, and lockout counters are keyed by the
  lower-cased address, so `Aarav@…` cannot buy itself a second allowance.
- An unknown email still runs a throwaway scrypt comparison, so sign-in timing
  does not reveal which addresses have accounts.
- The admin can clear a lockout or reset a password from `/admin/access`. If the
  only admin is locked out, `npm run access` does the same job from the machine
  that holds the database — that escape hatch is the only way back in without
  editing SQLite by hand.
- Every `/admin` page and every admin server action re-checks the role — hiding
  the nav link is not the control.
- Students can only rate, comment on or flag menus belonging to their own mess,
  and only for meals that have already been served.
- Hiding a meal is a soft delete (`menus.deleted_at`); ratings, comments and
  flags stay on record and the meal can be restored. Hiding a comment clears the
  public flag without deleting the student's words.
- Every admin change writes an `audit_log` row (who, what, when), shown on the
  dashboard.
- Public reviews show initials only; the full student name is admin-only.

---

## Design system

Tokens live in `app/globals.css` under `@theme`: `cream-50/100/200/300` surfaces,
`brand-500/600` actions, `cocoa-400/500/700/900` text, `leaf-100/700` good states,
`star` amber and `danger` red. Headings use Baloo 2, body copy uses Nunito.
Pill buttons are 44–56 px tall, cards are `rounded-3xl` with a soft warm shadow,
and admin tables collapse into cards on phones.

---

## Not included

Deployment is Vercel + Postgres, or one container and one volume
([DEPLOY.md](DEPLOY.md)); the e2e suite covers the flows listed above, not visual
regressions or load time.

Deliberately out of scope so far:

- **Transactional email.** Notifications are in-app only; sending mail needs a
  provider account and API key.
- **Report photos.** Needs object storage (and a moderation story for uploads).
- **Skip-meal credits.** Requires a refund policy and a billing integration
  before any number in it can be trusted.
- **PDF export.** The feedback table exports CSV; a PDF would need a rendering
  dependency, and the browser's own Print → Save as PDF covers the one-off case.
- **Horizontal scaling.** SQLite is a single-writer database, so the deploy is
  deliberately one instance. A multi-instance setup needs the Postgres move.
- **Schema migrations.** The schema is applied additively on boot; changing a
  live column needs a migration runner that does not exist yet.
