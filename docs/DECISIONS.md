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
