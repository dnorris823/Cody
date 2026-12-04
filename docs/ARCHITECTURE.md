# Cody architecture

What Cody is and how the pieces fit. 9 September 2026.

[PLAN.md](PLAN.md) covers the box, the network, and the runbook. D1 to D5 there
are settled and still hold. This document covers the agent itself and carries
decisions from D8 onward. Identifiers stay stable and are never renumbered, so
D6 and D7 keep their numbers in the plan and are marked superseded there.

## What Cody has to do

Four requirements, in the order they were stated.

1. **A markdown memory system** that a human can open and edit at any time.
   Folders and files for family member profiles, a daily log, events, important
   things, grocery lists, packing lists, vacation plans, and much more that
   nobody has thought of yet. Backed up nightly.
2. **Collect, aggregate, and summarize** from outside sources. Email and
   calendar first, read-only.
3. **Generate briefs.** A morning and weekly brief per family member, on a
   cycle. The content improves as Cody learns more about each person.
4. **Be extensible.** Neither Dominic nor his wife knows what Cody will be asked
   to do a year from now. Tasking it with something new should be easy, and
   anything worth keeping should become repeatable.

Requirement 4 is the one that shapes the design. A system where adding a job
means writing Python and redeploying fails it. A system where adding a job means
writing a markdown file passes it.

## The shape

Everything is files. That is the whole idea, and it falls out of requirement 1.

```
/srv/cody/
  memory/              a git repo, pushed to private GitHub nightly
    people/            one profile per family member
    log/               daily log, one file per day
    events/            what is happening and when
    lists/             groceries, packing, anything enumerable
    plans/             vacations, projects, longer-horizon things
    routines/          what Cody does on a schedule. See D13.
    inbox/             raw pulls from Gmail and Calendar, before summarizing
  briefs/              generated output, one file per person per cycle
```

Cody is a Claude Agent SDK process. The SDK ships Read, Write, Edit, Glob, and
Grep as built-in tools, so the memory system needs no storage layer of its own.
Cody reads and writes the same files a human reads and writes, using the same
operations. There is no schema to migrate, no query language, and no separate
CRUD API to keep in step with the file format.

## Decisions

### D8 Memory is markdown files in a git repo. Superseded by D15

> **Superseded by D15.** Family data now lives in one SQLite database. The reasoning below stays as the record of why the tree was chosen.

One directory tree of markdown, under git, on the server. Folders and files as
above, and freely extended.

The requirement was that a human can go in and CRUD things whenever they want.
Markdown in git meets it directly. The memory is editable in any editor,
diffable, revertable, and greppable, and Cody's own tools and the human's
tools are the same tools.

Text search over a family-sized corpus is fast enough with grep. Add an index
only when a measured search gets slow, not before.

Structure is a convention, not a schema. Cody creates folders it needs. The
directory listing above is a starting point, not a constraint.

### D9 Memory pushes to private GitHub in plaintext. Supersedes D7. Superseded by D16

> **Superseded by D16.** Nothing pushes to GitHub now. Backups are encrypted restic snapshots, which is close to the original D7 recommendation.

A nightly commit and push of `/srv/cody/memory` to a private GitHub repo,
readable.

This reverses D7, deliberately and with the threat analysis in front of us. What
it buys is reading and editing memory on github.com and in the GitHub mobile
app, without Tailscale. What it costs is the custody D7 spent a section arguing
against: family profiles, medical detail, and children's schedules sit in
plaintext on disks Anthropic and GitHub control, subject to breach and to legal
compulsion.

Three things follow, and they are not optional now:

- **The never-store tier is the load-bearing protection.** It was one defence
  among several when memory stayed in the house. It is now the main one. See
  `src/cody/classification.py`, which fails closed.
- **The memory repo is separate from this code repo.** Different repository,
  different access, different blast radius.
- **This repo still holds no family data at all**, including fixtures. The
  exception granted in D9 is for `cody-memory`, and it does not extend here.

Reopening this later is cheap. The memory is already a git repo, so switching to
an encrypted remote is a change of remote, not a migration.

### D10 One agent process over the file tree. Supersedes D6. Amended by D15

> **Amended by D15.** Still one agent process, and still no LibreChat, Mongo or Postgres. The agent now works through Cody's own tools over the database instead of file tools over a tree.

Cody is a single Claude Agent SDK process with a thin chat interface in front
of it.

With memory as files, the SDK's built-in file tools are the whole storage
layer, so one process covers both halves of the job. The asking-and-doing
split from section 02 of the plan survives as two entry points into one
process.

Cost of this choice: the chat UI is ours to write and maintain. It is small,
because streaming a session to a page is most of it.

### D11 Read-only Google ingest. Amended by D19

> **Amended by D19.** Still read-only. Cody now reads through its own Google account, not the family's accounts.

Gmail and Google Calendar, through the Google APIs, with read-only OAuth scopes
(`gmail.readonly`, `calendar.readonly`).

Read-only is the starting point on purpose. An agent that can send mail and move
appointments is a different risk, and it should be earned after the read half
proves useful. Ask before widening a scope.

Pulls land in `memory/inbox/` as raw files first, then get summarized into the
places they belong. Keeping the raw pull means a summarizing mistake is
recoverable, and it makes the daily log reproducible.

### D12 Briefs push to phones. Superseded by D17

> **Superseded by D17.** Briefs still reach phones without anyone checking. They go by web push and email instead of ntfy.

Each person's brief is pushed to their phone. Nobody opens anything to receive
it.

This is the requirement from the family-facing document: "You do not have to
remember to check anything. That is the whole idea." Push delivery is what
meets it.

ntfy, self-hosted on the box and reachable over the tailnet, keeps the content
inside the house and costs nothing per message. It needs an app install per
phone, which the plan already budgets for alongside Tailscale.

### D13 Routines are markdown files, swept by one timer. Amended by D20

> **Amended by D20.** The app schedules routines itself and catches up missed runs, so it no longer depends on a systemd timer. Where routine definitions live is still open.

A routine is a markdown file in `memory/routines/` with YAML frontmatter. One
systemd timer fires every fifteen minutes, reads every routine file, and runs
the ones that are due.

```markdown
---
name: morning-brief
schedule: "0 6 * * *"
audience: [dominic]
enabled: true
---

Read today's calendar and the last three days of the log. Write a short brief:
conflicts first, then anything with a deadline this week, then what is on the
lists. Say nothing if nothing needs saying.
```

This is the answer to requirement 4. Adding a job is writing a file, so Cody can
add one itself when asked, which is what "task it to do new things on the fly and
make them repeatable" means in practice. The path from ad-hoc to permanent is:
ask Cody to do something in chat, and if it was good, tell Cody to keep doing it.
It writes the routine file, the next sweep picks it up, and nothing was
redeployed.

One shared timer is what makes that work. A new routine file needs no root and
no deploy, so nothing stands between Cody writing the file and the next sweep
running it.

`Persistent=true` on the timer catches up a sweep missed while the box was
down, which is the reason the plan uses systemd timers.

## The rebuild, December 2026

D14 to D20 rebuild Cody as a web app with a database. Seven requirements drove
it: always on, reachable from Android and iPhone, calendar and chores first, an
AI agent to talk to, a frontend to change things directly, a real database that
is not GitHub, and privacy first. Sections above that these decisions replace
are marked in place.

### D14 Rebuild as a TypeScript web app

Cody is one TypeScript process in `app/`: a Hono server and a React frontend.
Each person saves the frontend to the home screen of their phone.

The frontend is now half the project, and Claude Code does the maintenance. One
language gives it one toolchain. The Python code under `src/` stays until the
new app does everything it did.

### D15 Family data lives in one SQLite database. Supersedes D8

People, areas, chores, settings, Cody's context notes and the history log live
in one SQLite file. The app edits context notes as markdown.

The family asked for something that behaves like a real database. The data will
stay at a few megabytes for years, and one file is easy to back up, move and
restore. Every write appends a history entry. That log keeps the "revertable"
property D8 got from git, and it feeds undo and the year-end review.

### D16 Backups are encrypted restic snapshots. Supersedes D9

Nothing pushes to GitHub. restic sends an encrypted snapshot to Backblaze B2
every night.

D9 traded away D7's reasoning to get git history. D15 gives history through the
log, so that trade no longer buys anything. The never-store guard stays on every
write: a rented server holds the live copy, and a backup provider holds the
encrypted one.

### D17 Notifications are web push and email. Supersedes D12

The home-screen app receives web push. Briefs also go out by email from Cody's
own Gmail account.

Web push needs no extra app on either phone. iPhone web push works only after
the app is added to the home screen.

### D18 Tailscale identity is the login

`tailscale serve` adds the signed-in person's login to each request it forwards.
The server listens on 127.0.0.1 only and matches that login to a row in the
users table.

Every phone already runs Tailscale under D5. Signing in to Tailscale with Google
brings Google's two-factor login, so there is no second login to build. Google
sign-in inside the app is needed only if Cody becomes a public website.

### D19 Cody has its own Google account. Amends D11

Cody reads Gmail and Calendar through its own Google account. Family members
share their calendars with it and forward mail to it with filters. Scopes stay
read-only.

Cody never holds a login token for a family member's account. Unsharing a
calendar cuts Cody off from it.

### D20 Run on a rented server first. Defers D2 and D4

Cody runs on a development PC first, then on a small rented server with 2 to 4
GB of RAM for a month or two. The home box is decided after the house move.

A rented server costs less than a $200 box for about three years, does not have
to move, and stays up during home power and internet outages. The data is one
file, so changing hosts is a copy. The app schedules routines itself and runs
any it missed, which replaces the catch-up that D13 got from a systemd timer.

## What runs on the box

> This table describes the design before D14. The rebuilt app is one process,
> `app/server/main.ts`, behind `tailscale serve`, plus a nightly restic backup.

| Process | What it is |
|---|---|
| `cody-chat` | The asking half. Thin web UI over an Agent SDK session, bound to 127.0.0.1, published by `tailscale serve`. |
| `cody-sweep` | The doing half. Fires every fifteen minutes, runs due routines. One pass per firing, not a daemon. |
| `cody-backup` | Nightly. Commits `memory/` and pushes to private GitHub. |
| `ntfy` | Push notifications to the phones, inside the tailnet. |

Nothing runs a model locally. Every heavy operation is an outbound HTTPS call to
the Anthropic API, so the box is not the bottleneck and an N150 is fine.

## How the briefs get better

Requirement 3 says the content improves as Cody learns more about each person.
That improvement lives in `memory/people/`, not in the model.

Each brief run may append to the person's profile: what they cared about, what
they ignored, what turned out to be wrong. The next run reads the profile before
writing. The mechanism is Cody editing a markdown file it will read again
tomorrow, which is the same mechanism as everything else here.

This is also why the profiles must stay legible and editable by hand. When Cody
learns something wrong about someone, the fix is opening the file and deleting
the line.
