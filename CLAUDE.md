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

No application code yet. Hardware is decided but not ordered. **O1** blocks the
order, and **D6** and **D7** block deployment. Both have a recommendation in the
plan, neither is settled.

That means the stack below is the proposal, not a commitment. Build toward it,
but if a change would settle D6 or D7 by implication, say so and ask.

## The stack, as proposed in D6

| Service | Role |
|---|---|
| `chat` | LibreChat, the asking half. Claude API behind it, MCP for tools. |
| `mongo` | LibreChat conversation store. Not family memory. Never conflate the two. |
| `postgres` | Family memory, authoritative. pgvector if semantic recall is needed. This is what gets backed up. |
| `worker` | The doing half. Python, Claude Agent SDK, woken by a systemd timer. Reads and writes `postgres`. |
| `mcp-*` | One tool server per capability: calendar, files, memory. Each has its own scoped credential. |

Nothing runs a model locally. Every heavy operation is an outbound HTTPS call,
so the API round trip is the bottleneck, not the CPU. The whole stack should sit
near 2 to 3 GB resident on a 16 GB box.

## Rules that constrain the code

These come out of the plan. Breaking one silently undoes a decision.

**This repository is on GitHub, so no family data ever lands here.** D7 removes
GitHub from the family-data path on purpose. A private repo is access-controlled,
not confidential. This repo holds code, compose files, and the Tailscale ACL
policy. It does not hold schedules, notes, medical detail, or anything about the
kids, including in fixtures, test data, and example configs. Invent fake data
instead.

**Enforce the data classification in the write path, not only in the prompt.**
Three tiers, and a model following instructions is not enforcement:

- *Never stored.* Passwords, account numbers, card numbers, SSNs, API keys. Cody
  refuses and says why.
- *Local only.* Medical detail, children's school and schedule specifics, home
  address, financial detail. Server and encrypted backup only.
- *Freely stored.* Reminders, shopping lists, general notes, anything that
  identifies nobody.

Tag data when it arrives, not when it leaves.

**Bind every published container port to `127.0.0.1`.** Write
`127.0.0.1:3080:3080`, never `3080:3080`. Docker writes its own iptables rules
that bypass UFW, so a bare port mapping exposes the service on the LAN while UFW
still reports it blocked. `tailscale serve` is the only thing that should reach
a service.

**Never suggest `tailscale funnel`.** It looks like `tailscale serve` and does
the opposite. It publishes to the public internet, which is the exact thing D5
exists to prevent.

**Secrets live in root-owned env files at 0600, outside any git repository.**
Not in `compose.yml`, not in this repo. Scope every credential to one capability
so that one leak is not total loss. The Anthropic key for the server is separate
from any other key and carries a spend limit.

**Cody runs unattended.** It must survive reboots, power loss, network drops,
and API errors without a human at the keyboard. Prefer systemd timers over cron,
because `Persistent=true` catches up a run missed while the box was down.

## What belongs in this repository

- The `worker` service and its tools.
- MCP server implementations.
- `compose.yml` and container hardening.
- The Tailscale ACL policy file. The plan wants it in version control so the
  house move is a configuration change rather than something to remember.
- The one-page handoff card from Phase 5.
- Docs.

## Working agreement

- `main` is the only branch for now. Commit straight to it.
- Branches and pull requests start once the first real code lands.
- Keep commits small. Say why, not only what.
- Record decisions in `docs/DECISIONS.md`. If a decision changes something in
  `docs/PLAN.md`, edit the plan too. It is a living document.
- No stack choices the plan has not named. Ask instead.
