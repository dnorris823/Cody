# Cody

Cody is an AI agent that acts as chief of staff for the Norris family. It runs
on a dedicated always-on Linux mini PC in the home, reachable from both phones
over Tailscale, at home and away.

It does two jobs. It answers questions you ask it, and it tells you things you
did not ask, such as the double booking on Tuesday and the registration that
expires Friday.

## Status

Scaffolded. The Python project builds and the checks pass. There is no agent
yet.

- Hardware decided, purchase pending. **O1** blocks the order.
- **D6** (the agent stack) and **D7** (where family memory lives) block
  deployment. Both have a recommendation. Neither is settled.

## Getting started

Python 3.12, matching Ubuntu Server 24.04 LTS on the server.

```sh
uv sync --extra dev
uv run pytest
uv run ruff check . && uv run ruff format --check . && uv run mypy
```

Copy `.env.example` to `.env` for local work. It carries names, never values.

## Start here

| Document | What it is |
|---|---|
| [docs/THE-SHORT-VERSION.md](docs/THE-SHORT-VERSION.md) | What Cody is and why, in plain language. Read this one first. |
| [docs/PLAN.md](docs/PLAN.md) | Decision record and runbook. The source of truth. |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Decisions made in this repo since the plan. |
| [CLAUDE.md](CLAUDE.md) | Instructions for Claude Code working here. |
| [docs/household-agent-server.html](docs/household-agent-server.html) | The original artifact. Renders with working progress checkboxes. Snapshot, not source of truth. |

## Layout

| Path | Contents |
|---|---|
| `src/cody/` | The package. `classification.py` is the three-tier privacy rule, enforced in the write path. |
| `tests/` | pytest. |
| `deploy/` | Everything that runs on the server: compose skeleton, Dockerfile, Tailscale policy, systemd timers, backup script. |
| `docs/` | The plan and the decision log. |

## One rule worth knowing up front

No family data goes in this repository. D7 keeps GitHub out of the family-data
path deliberately. Postgres on the server is authoritative and restic to
Backblaze B2 is the offsite copy. This repo holds code and configuration only,
including in test fixtures.

## Working agreement

`main` is the only branch for now. Commit directly to it. Branches and pull
requests start once the first real code lands.
