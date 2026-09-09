# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What Cody is

Cody is an AI agent that acts as chief of staff for the Norris family. It runs as
a long-lived service on an always-on Linux machine inside the home.

Two constraints follow from that and shape most decisions:

- Cody runs unattended. It must survive reboots, network drops, and API errors
  without a human restarting it.
- Cody handles family data. Treat calendars, messages, documents, and contacts as
  private. Keep them on the home machine unless the plan says otherwise.

## Current state

Early setup. There is no application code yet, and no stack is chosen. The
`.gitignore` is the standard Python template, which points at Python, but treat
that as unconfirmed until `docs/PLAN.md` says so.

Do not scaffold an application, pick a framework, or add dependencies before the
plan names them. Ask instead.

## Source of truth

`docs/PLAN.md` holds the plan for Cody. It is a living document. When the plan
and this file disagree, the plan wins, and you should update this file to match.

Record every decision that closes an open question in `docs/DECISIONS.md`. One
entry per decision, with the date and the reason.

## Working agreement

- `main` is the only branch for now. Commit straight to it.
- Branches and pull requests start once the first real code lands.
- Keep commits small and write a message that says why, not only what.
- Never commit secrets, API keys, tokens, or family data. Use a local `.env`
  file, which `.gitignore` already excludes.

## Repository layout

| Path | Contents |
|---|---|
| `CLAUDE.md` | This file. |
| `README.md` | Short description of the project. |
| `docs/PLAN.md` | The living plan. Source of truth for scope. |
| `docs/DECISIONS.md` | Dated log of decisions and the reason for each. |
