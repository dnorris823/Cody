# Decisions

Decisions made in this repository since the plan was written.

The plan holds its own decision record, D1 to D7, and its own open items, O1 to
O3. Those live in [PLAN.md](PLAN.md) and stay there. Do not copy them here, and
do not renumber them. Cite them by identifier.

This file is for decisions the plan does not cover, such as repository layout,
language and library choices, and anything settled while building. When a
decision here changes the plan, edit the plan too.

## Template

```
## YYYY-MM-DD Short title

Decision: what we chose.
Reason: why we chose it.
Alternatives: what we rejected, and why.
```

## 2026-09-08 Python toolchain

Decision: uv, hatchling, ruff, mypy strict, pytest. Python 3.12.

Reason: 3.12 is what Ubuntu Server 24.04 LTS ships, and D3 picks that OS, so
developing on the version the box runs removes a class of surprise at deploy
time. The rest is the ordinary current default and none of it is load-bearing.
mypy runs strict because the write path enforces a privacy rule, and a type
error there is a leak rather than a crash.

Alternatives: Poetry, which uv replaces for our purposes. Newer Python, rejected
because the container should match the host.

## 2026-09-08 Managed Agents considered and rejected

Decision: self-host the agent loop. Do not use Anthropic Managed Agents.

Reason: Managed Agents would remove the worker and the scheduler entirely, since
scheduled deployments fire sessions on a cron cadence with no client-side timer.
It is genuinely less code. It also runs the loop and hosts the tool sandbox on
Anthropic infrastructure, which is exactly the custody D1 and D7 exist to avoid.
Family memory would leave the house to be operated on, not only to be answered.

Worth writing down because the tradeoff is real and will look attractive again.

Alternatives: Managed Agents with scheduled deployments. Rejected on custody,
not on capability.

## 2026-09-08 Enforce the classification rule in code, not only in the prompt

Decision: every store write goes through `cody.classification.guard_write`,
which raises. A pattern scan runs on every write as a backstop.

Reason: section 03 of the plan says to enforce the rule in the write path so it
does not depend on a model following instructions. A guard that returns a
boolean can be ignored by forgetting to check it, so it raises instead.

Alternatives: system prompt only, which the plan explicitly rejects. A logging
warning rather than an exception, rejected for the same reason.

## 2026-09-08 Keep the artifact HTML in the repo

Decision: keep `household-agent-server.html` alongside the markdown conversion.

Reason: the artifact renders the runbook with checkboxes that save progress, and
that is genuinely useful while working through the phases. The markdown is the
version that diffs and the version tooling can read.

Alternatives: markdown only, which loses the checkboxes. HTML only, which cannot
be reviewed in a diff and cannot be read by tooling without stripping tags.

## 2026-09-08 Split the plan into two documents

Decision: `PLAN.md` holds the decision record and runbook.
`THE-SHORT-VERSION.md` holds the family-facing explanation.

Reason: the artifact already treated them as two documents with separate
footers. They have different readers, and the short version is the one to hand
to someone who is deciding whether to say yes.

Alternatives: one file. Rejected because the technical half buries the pitch.

## 2026-09-08 Commit straight to main for now

Decision: no branches and no pull requests until the first real code lands.
Reason: the repo holds only planning documents. Review overhead buys nothing yet.
Alternatives: branch per change from the start. Rejected as premature.
