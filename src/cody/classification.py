"""The never-store rule, enforced on the way in.

Section 03 of `docs/PLAN.md` defines three tiers and says to enforce them in the
write path rather than trusting the system prompt. D9 in `docs/ARCHITECTURE.md`
then changed what that enforcement has to do.

Under the original D7, memory stayed in the house and the tiers decided where a
value was allowed to travel. Under D9 the whole memory repo pushes to private
GitHub in plaintext, so there is no longer a destination that local-only data is
kept away from. The travel rules collapsed. What did not collapse is the top
tier, and it now carries the weight alone: a credential written into memory
tonight is a credential on GitHub tomorrow.

So this module does two things:

1. `guard_write` refuses anything tagged `NEVER`, and refuses anything that
   matches a never-store pattern whatever its tag says.
2. `Sensitivity` stays as a label, written into file frontmatter. Nothing
   enforces a destination from it today. It is there because it is Cody's own
   signal about what a file holds, because the briefs should treat a medical
   note differently from a grocery list, and because switching the memory remote
   back to something encrypted becomes a policy change rather than a re-tagging
   project.

The pattern scan is a backstop. It catches shapes it knows about. It will not
catch a password that looks like an ordinary word, and it is not a reason to
relax the tagging discipline.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from enum import StrEnum

__all__ = [
    "Finding",
    "NeverStoreError",
    "Sensitivity",
    "guard_write",
    "scan_for_never_store",
]


class Sensitivity(StrEnum):
    """What a piece of memory holds.

    A label, not an access control. See the module docstring for why the
    enforcement narrowed to the top tier under D9.
    """

    NEVER = "never"
    """Passwords, account numbers, card numbers, SSNs, API keys.

    Not stored at all. Not in memory, not in a note, not temporarily. Cody
    refuses and says why.
    """

    LOCAL = "local"
    """Medical detail, children's school and schedule specifics, home address,
    financial detail.

    Stored, and it reaches GitHub under D9. Tagged so that Cody knows to handle
    it with care, and so the custody decision can be revisited without having to
    re-read every file.
    """

    FREE = "free"
    """Reminders, shopping lists, general notes, anything that identifies
    nobody.
    """


class NeverStoreError(Exception):
    """Raised when a write contains something that is never stored."""


@dataclass(frozen=True, slots=True)
class Finding:
    """One never-store pattern matched in a piece of text."""

    kind: str
    """What the pattern is, such as `card_number`. Never the matched text."""

    start: int
    end: int

    def redacted(self) -> str:
        """A description safe to log. The match itself never appears."""
        return f"{self.kind} at offset {self.start}"


# These patterns describe shapes, not meaning. Every one has false positives and
# false negatives. They exist so a mis-tagged secret still fails closed.
#
# The Google entries are here because D11 authenticates to Gmail and Calendar
# with OAuth, so those are the credentials most likely to end up pasted into a
# note on this particular system.
_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("anthropic_api_key", re.compile(r"sk-ant-[A-Za-z0-9_\-]{20,}")),
    ("google_api_key", re.compile(r"\bAIza[0-9A-Za-z_\-]{35}\b")),
    ("google_oauth_client_secret", re.compile(r"\bGOCSPX-[A-Za-z0-9_\-]{20,}")),
    ("aws_access_key_id", re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b")),
    ("github_token", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{36,}\b")),
    ("json_web_token", re.compile(r"\beyJ[A-Za-z0-9_\-]{10,}\.eyJ[A-Za-z0-9_\-]{10,}\.")),
    ("private_key_block", re.compile(r"-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----")),
    (
        "ssn",
        # Excludes the ranges the SSA never issues.
        re.compile(r"\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b"),
    ),
    ("card_number", re.compile(r"\b(?:\d[ -]?){12,18}\d\b")),
    (
        "credential_assignment",
        re.compile(
            r"\b(?:password|passwd|pwd|api[_\- ]?key|secret|token|account[_\- ]?number)\b"
            r"\s*[:=]\s*\S+",
            re.IGNORECASE,
        ),
    ),
)


def _luhn_ok(digits: str) -> bool:
    """Luhn check, used to keep long ordinary numbers out of the card match."""
    total = 0
    for index, char in enumerate(reversed(digits)):
        value = int(char)
        if index % 2:
            value *= 2
            if value > 9:
                value -= 9
        total += value
    return total % 10 == 0


def scan_for_never_store(text: str) -> list[Finding]:
    """Return every never-store pattern found in `text`.

    Findings never carry the matched text, so they are safe to log.
    """
    findings: list[Finding] = []
    for kind, pattern in _PATTERNS:
        for match in pattern.finditer(text):
            if kind == "card_number":
                digits = re.sub(r"\D", "", match.group())
                if not (13 <= len(digits) <= 19 and _luhn_ok(digits)):
                    continue
            findings.append(Finding(kind=kind, start=match.start(), end=match.end()))
    return sorted(findings, key=lambda f: (f.start, f.kind))


def guard_write(text: str, tier: Sensitivity = Sensitivity.LOCAL) -> None:
    """Fail unless `text` may be written to memory at all.

    Call this on the way in to every write. It raises rather than returning a
    boolean so that a forgotten check is a crash, not a silent leak.

    The default tier is LOCAL rather than FREE on purpose. Guessing wrong about
    an untagged note should over-protect it, not under-protect it.

    Raises:
        NeverStoreError: the tier is NEVER, or the text matches a never-store
            pattern regardless of its tier.
    """
    if tier is Sensitivity.NEVER:
        raise NeverStoreError(
            "Refusing to store data tagged never. Passwords, account numbers, "
            "card numbers, SSNs, and API keys are not stored at all."
        )

    findings = scan_for_never_store(text)
    if findings:
        detail = ", ".join(finding.redacted() for finding in findings)
        raise NeverStoreError(
            f"Refusing to store data that looks like a secret: {detail}. "
            f"Tagged {tier.value}, but the never-store scan matched. "
            f"Memory pushes to GitHub nightly under D9, so this would leave the house."
        )
