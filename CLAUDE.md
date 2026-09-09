# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What Cody is

Cody is an AI agent that acts as chief of staff for the Norris family. It runs
as a long-lived service on a dedicated always-on Linux mini PC in the home. The
plan calls it "the agent" throughout, because the name came later. Same thing.

Cody does two jobs, and the split shapes the whole design:

- **Asking.** A family member opens a URL on a phone and asks a question. This
  is a chat interface.
- **Doing.** Nobody asks. Cody sweeps the calendar at 6 a.m., finds the
  conflict, notices the renewal date, writes the weekly digest. This is a
  scheduled worker with no interface.

Both halves share one memory store. That sharing is where the value is. Do not
propose a design that collapses the two halves into one service.

## Read the plan first

`docs/PLAN.md` is the source of truth. It holds the decision record and the
runbook. `docs/THE-SHORT-VERSION.md` is the same project explained to the
family, and it is the better statement of what Cody is for.

`docs/household-agent-server.html` is the original Claude artifact, kept because
it renders with working progress checkboxes. It is a snapshot, not the source of
truth. When it and `PLAN.md` differ, `PLAN.md` wins.

Decisions carry stable identifiers, D1 to D7 for decisions and O1 to O3 for open
items. Cite them by identifier. Never renumber them, even after an item
resolves.

## Current state

The Python project is initialized and the checks pass. There is no agent yet.

Hardware is decided but not ordered. **O1** blocks the order, and **D6** and
**D7** block deployment. Both have a recommendation in the plan, neither is
settled.

That means the stack below is the proposal, not a commitment. Build toward it,
but if a change would settle D6 or D7 by implication, say so and ask.

What exists so far:

- `src/cody/classification.py`, the three-tier rule enforced in code. Real, and
  tested.
- `src/cody/config.py`, settings read from the environment.
- `src/cody/worker.py`, an entry point that loads settings and then refuses to
  invent a digest, because D6 is not settled.
- `deploy/`, the compose skeleton, Dockerfile, Tailscale policy, systemd units,
  and the backup script. Phase 0 asks for the compose skeleton before the
  hardware arrives, which is why it is here already.

## The stack, as proposed in D6

| Service | Role |
|---|---|
| `chat` | LibreChat, the asking half. Claude API behind it, MCP for tools. |
| `mongo` | LibreChat conversation store. Not family memory. Never conflate the two. |
| `postgres` | Family memory, authoritative. pgvector for semantic recall. This is what gets backed up. |
| `worker` | The doing half. Python, Claude Agent SDK, woken by a systemd timer. One pass per firing, not a daemon. |
| `mcp-*` | One tool server per capability: calendar, files, memory. Each has its own scoped credential. |

Nothing runs a model locally. Every heavy operation is an outbound HTTPS call,
so the API round trip is the bottleneck, not the CPU. The whole stack should sit
near 2 to 3 GB resident on a 16 GB box.

The worker uses the **Claude Agent SDK** (`claude-agent-sdk`), which is Claude
Code packaged as a library. It is a different package from the Anthropic API SDK
(`anthropic`). Do not substitute one for the other. Default model is
`claude-opus-5`, set in `cody.config`.

## Rules that constrain the code

These come out of the plan. Breaking one silently undoes a decision.

**This repository is on GitHub, so no family data ever lands here.** D7 removes
GitHub from the family-data path on purpose. A private repo is access-controlled,
not confidential. This repo holds code, compose files, and the Tailscale ACL
policy. It does not hold schedules, notes, medical detail, or anything about the
kids, including in fixtures, test data, and example configs. Invent fake data
instead.

**Every write to a store goes through `cody.classification.guard_write`.** It
takes the text, the tier assigned at ingest, and the sink. It raises rather than
returning a boolean, so a forgotten check is a crash instead of a silent leak.
Do not add a store that writes around it.

Three tiers, per section 03 of the plan:

- *Never stored.* Passwords, account numbers, card numbers, SSNs, API keys. Cody
  refuses and says why.
- *Local only.* Medical detail, children's school and schedule specifics, home
  address, financial detail. Server and encrypted backup only.
- *Freely stored.* Reminders, shopping lists, general notes, anything that
  identifies nobody.

Tag data when it arrives, not when it leaves. The pattern scan in that module is
a backstop for mis-tagged data, not a substitute for tagging.

**Bind every published container port to `127.0.0.1`.** Write
`127.0.0.1:3080:3080`, never `3080:3080`. Docker writes its own iptables rules
that bypass UFW, so a bare port mapping exposes the service on the LAN while UFW
still reports it blocked. `tailscale serve` is the only thing that should reach
a service.

**Never suggest `tailscale funnel`.** It looks like `tailscale serve` and does
the opposite. It publishes to the public internet, which is the exact thing D5
exists to prevent.

**Secrets live in root-owned env files at 0600 under `/etc/cody`, outside any
git repository.** Not in `compose.yml`, not in this repo. One file per service,
so one leaked file is not total loss. The Anthropic key for the server is
separate from every other key and carries a spend limit.

**Cody runs unattended.** It must survive reboots, power loss, network drops,
and API errors without a human at the keyboard. Prefer systemd timers over cron,
because `Persistent=true` catches up a run missed while the box was down.

## Layout

```
src/cody/            The package
  classification.py  Three-tier rule, enforced in the write path
  config.py          Settings from the environment
  worker.py          The doing half, entry point `cody-worker`
tests/               pytest
deploy/              Everything that runs on the server
  compose.yml        The split stack from D6
  Dockerfile         Worker image, Python 3.12
  tailscale-acl.json Tailnet policy, in version control per section 10
  cody-backup.sh     pg_dump then restic
  systemd/           Timers and units
docs/                The plan and the decision log
```

## Commands

The project uses uv. Python 3.12, matching Ubuntu Server 24.04 LTS from D3. Do
not use syntax the container cannot run.

```sh
uv sync --extra dev     # install
uv run pytest           # tests
uv run ruff check .     # lint
uv run ruff format .    # format
uv run mypy             # types, strict
```

CI runs all four on push and pull request. Keep them green.

## Working agreement

- `main` is the only branch for now. Commit straight to it.
- Branches and pull requests start once there is something worth reviewing.
- Keep commits small. Say why, not only what.
- Record decisions in `docs/DECISIONS.md`. If a decision changes something in
  `docs/PLAN.md`, edit the plan too. It is a living document.
- No stack choices the plan has not named. Ask instead.
