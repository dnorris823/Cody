# Cody

Cody is an AI agent that acts as chief of staff for the Norris family. It runs
on a dedicated always-on Linux mini PC in the home, reachable from every device
over Tailscale.

It does two jobs. It answers what you ask it, and it tells you things you did
not ask: the double booking on Tuesday, the registration that expires Friday.

Its memory is a tree of markdown files you can open and edit yourself.

## Status

Being rebuilt as a web app with a database. See D14 to D20 in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

| | |
|---|---|
| Built | The app shell, Tailscale logins, chores by area, a history log, settings |
| Next | Push notifications, calendar reading, the morning brief, chat |
| Tracking | GitHub issues, grouped into phase milestones |

The app lives in [app/](app/README.md). The Python code in `src/` is the earlier
design. The section below describes it, and it stays until the app replaces it.

## How it worked before the rebuild

Everything is files. Cody's memory is a git repo of markdown at
`/srv/cody/memory`, holding one profile per family member, a daily log, events,
lists, plans, and whatever else turns out to be needed. A human edits it in any
editor. Cody edits it with the Claude Agent SDK's built-in file tools. Same
files, same operations, no database in between.

A routine is a markdown file with a cron schedule in its frontmatter. One timer
sweeps them every fifteen minutes and runs whichever are due. That is the whole
extensibility story: when Cody does something worth repeating, you tell it to
keep doing it, and it writes the file itself. Nothing is redeployed.

Briefs push to phones over ntfy rather than waiting in a chat window, because a
brief you have to remember to check is not doing its job.

## Start here

| Document | What it is |
|---|---|
| [docs/THE-SHORT-VERSION.md](docs/THE-SHORT-VERSION.md) | What Cody is and why, in plain language. Read this first. |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How it works. Decisions D8 onward. |
| [docs/PLAN.md](docs/PLAN.md) | The box, the network, the runbook. D1 to D5. |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Decisions made since the plan. |
| [CLAUDE.md](CLAUDE.md) | Instructions for Claude Code working here. |

## One rule worth knowing up front

No family data goes in this repository, including in fixtures. Cody's memory
lives in a separate repo. This one holds code and configuration.

That separation matters more than it used to. D9 reversed the plan's original
position and sends the memory repo to private GitHub in plaintext, so the
never-store rule is now the only thing standing between a credential written
into a note and a credential on GitHub. It is enforced twice: on the write path,
and again by an audit that aborts the nightly push.

## Getting started

Python 3.12, matching Ubuntu Server 24.04 LTS on the server.

```sh
uv sync --extra dev
uv run pytest
uv run ruff check . && uv run ruff format --check . && uv run mypy
```

Copy `.env.example` to `.env` for local work. It carries names, never values.

## Layout

| Path | Contents |
|---|---|
| `src/cody/` | The package. |
| `tests/` | pytest. |
| `deploy/` | compose, Dockerfile, Tailscale policy, systemd timers. |
| `examples/` | Routine and profile templates to copy into the memory tree. |
| `docs/` | The plan, the architecture, the decision log. |
