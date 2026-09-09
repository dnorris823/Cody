# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What Cody is

Cody is an AI agent that acts as chief of staff for the Norris family. It runs
on a dedicated always-on Linux mini PC in the home, reachable from every device
over Tailscale.

Four things it has to do, in the order they were asked for:

1. **A markdown memory system** a human can open and edit at any time.
2. **Collect and summarize** from outside sources. Gmail and Calendar first,
   read-only.
3. **Generate briefs** per person, on a cycle, getting better as it learns.
4. **Be extensible.** Tasking Cody with something new should be easy, and
   anything worth keeping should become repeatable.

Requirement 4 is the one that shapes the design. If adding a job means writing
Python and redeploying, the design has failed. Adding a job means writing a
markdown file.

## Read the docs first

| Document | What it is |
|---|---|
| `docs/ARCHITECTURE.md` | What Cody is and how it works. Decisions D8 onward. **Start here.** |
| `docs/PLAN.md` | The box, the network, the runbook. D1 to D5 hold. D6 and D7 are superseded. |
| `docs/THE-SHORT-VERSION.md` | The project explained to the family. The best statement of what Cody is for. |
| `docs/DECISIONS.md` | Decisions made in this repo since the plan. |

Decisions carry stable identifiers. Cite them by identifier and never renumber
them, including the superseded ones.

Two reversals happened after the plan was written, and both matter:

- **D9 supersedes D7.** Memory pushes to private GitHub in plaintext. The
  original reasoning against that is still in section 03 of the plan and was not
  refuted, it was traded away on purpose. Read D9 before reopening it.
- **D10 supersedes D6.** No LibreChat, no Mongo, no Postgres. Markdown memory
  removed the reason for all three.

## Current state

The memory system, the routine scheduler, the never-store guard, and the agent
runner are written and tested. The chat interface is not built. The Gmail and
Calendar ingest is not built. Nothing has run on real hardware, because the box
is not ordered yet: **O1** still blocks it.

## The shape

Everything is files.

```
/srv/cody/
  memory/     a git repo, pushed to private GitHub nightly
    people/   one profile per family member
    log/      daily log
    events/   what is happening and when
    lists/    groceries, packing, anything enumerable
    plans/    vacations, projects
    routines/ what Cody does on a schedule
    inbox/    raw pulls from Gmail and Calendar
  state/      routine last-run times, deliberately outside the git repo
  briefs/     generated output
```

Cody is a Claude Agent SDK process with `cwd` set to the memory root. The SDK's
built-in Read, Write, Edit, Glob, and Grep tools are the CRUD layer. There is no
storage abstraction, no schema, and no query language. Cody edits the same files
a human edits.

The SDK (`claude-agent-sdk`) is Claude Code packaged as a library, and it drives
the Claude Code CLI as a subprocess. It is a different package from the
Anthropic API SDK (`anthropic`). Do not substitute one for the other. The
container installs `@anthropic-ai/claude-code` for this reason; without it the
first query raises `CLINotFoundError`.

## Rules that constrain the code

Breaking one of these silently undoes a decision.

**No family data in this repository, ever.** D9 grants an exception for the
`cody-memory` repo, and it does not extend here. That includes fixtures, test
data, and examples. Invent everything.

**The never-store tier is the load-bearing protection now.** Under the original
D7 a leaked credential in a note stayed in the house. Under D9 it is on GitHub
by morning. Two mechanisms, and both must stay:

- `cody.classification.guard_write` on the write path. It raises, so a forgotten
  check is a crash rather than a silent leak.
- `Memory.audit` before the nightly push. Cody edits the tree with its own file
  tools, which do not go through `Memory.write`, so the audit is what closes
  that gap. A finding aborts the push.

Never weaken either one to make a test pass.

**Bind every published container port to `127.0.0.1`.** Docker writes iptables
rules that bypass UFW, so a bare port mapping exposes the service on the LAN
while UFW still reports it blocked. `tailscale serve` is the only thing that
should reach a service.

**Never suggest `tailscale funnel`.** It looks like `tailscale serve` and
publishes to the public internet instead. That is what D5 exists to prevent.

**Google access is read-only.** `gmail.readonly` and `calendar.readonly`. An
agent that can send mail and move appointments is a different risk. Ask before
widening a scope.

**Cody runs unattended.** It survives reboots, power loss, network drops, and
API errors with nobody at the keyboard. One bad routine must not stop the
others. Prefer systemd timers over cron, because `Persistent=true` catches up a
run missed while the box was down.

**Bound the spend.** `max_turns` on every agent run. The API spend limit is the
real ceiling, but that one takes a month to notice.

## Layout

```
src/cody/
  agent.py           Agent SDK session and Cody's system prompt
  backup.py          Audit, commit, push. Entry point `cody-backup`
  classification.py  The never-store guard
  config.py          Settings from the environment
  memory.py          The markdown tree: read, write, audit, git
  notify.py          ntfy push
  routines.py        Routine files and scheduling
  sweep.py           The doing half. Entry point `cody-sweep`
tests/
deploy/              compose, Dockerfile, Tailscale policy, systemd timers
examples/            Templates to copy into the memory tree
docs/
```

## Commands

uv, Python 3.12, matching Ubuntu Server 24.04 LTS from D3. Do not use syntax the
container cannot run.

```sh
uv sync --extra dev
uv run pytest
uv run ruff check .
uv run ruff format .
uv run mypy
```

CI runs all four on push and pull request. Keep them green.

## Working agreement

- `main` is the only branch for now. Commit straight to it.
- Keep commits small. Say why, not only what.
- Record decisions in `docs/DECISIONS.md`. When one supersedes something in
  `docs/PLAN.md` or `docs/ARCHITECTURE.md`, mark the old decision superseded in
  place rather than deleting its reasoning.
