"""The data classification rule from the plan, enforced in code.

`docs/PLAN.md` section 03 defines three tiers and says to enforce them in the
write path rather than trusting the system prompt. This module is that
enforcement. The prompt still carries the rule, because a refusal with an
explanation is a better experience than an exception, but the prompt is not
what makes the rule hold.

Two things happen here:

1. Every value written to memory carries an explicit `Sensitivity` assigned at
   ingest. The plan is specific about this: tag data when it arrives, not when
   it leaves.
2. A pattern scan runs on every write as a backstop, so a mis-tagged secret
   still fails closed.

The scan is a backstop and nothing more. It catches shapes it knows about. It
will not catch a password that looks like an ordinary word, and it is not a
reason to relax the tagging discipline.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from enum import StrEnum

__all__ = [
    "NeverStoreError",
    "Sensitivity",
    "Sink",
    "SinkNotAllowedError",
    "guard_write",
    "scan_for_never_store",
]


class Sensitivity(StrEnum):
    """How far a piece of data is allowed to travel."""

    NEVER = "never"
    """Passwords, account numbers, card numbers, SSNs, API keys.

    Not stored at all. Not in memory, not in a note, not temporarily.
    """

    LOCAL = "local"
    """Medical detail, children's school and schedule specifics, home address,
    financial detail.

    The server and the encrypted backup. Never a plaintext remote store.
    """

    FREE = "free"
    """Reminders, shopping lists, general notes, anything that identifies
    nobody.
    """


class Sink(StrEnum):
    """Somewhere data can be written."""

    POSTGRES = "postgres"
    """The authoritative store on the server. Local, per D7."""

    ENCRYPTED_BACKUP = "encrypted_backup"
    """restic to Backblaze B2. Encrypted before it leaves the house."""

    REMOTE_PLAINTEXT = "remote_plaintext"
    """Anything that lands readable on someone else's disk, including this git
    repository. D7 removes GitHub from the family-data path deliberately.
    """


_ALLOWED: dict[Sensitivity, frozenset[Sink]] = {
    Sensitivity.NEVER: frozenset(),
    Sensitivity.LOCAL: frozenset({Sink.POSTGRES, Sink.ENCRYPTED_BACKUP}),
    Sensitivity.FREE: frozenset({Sink.POSTGRES, Sink.ENCRYPTED_BACKUP, Sink.REMOTE_PLAINTEXT}),
}


class NeverStoreError(Exception):
    """Raised when a write contains something that is never stored."""


class SinkNotAllowedError(Exception):
    """Raised when a write would send data somewhere its tier forbids."""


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


# Ordered most specific first, so a match reports the useful name.
#
# These patterns describe shapes, not meaning. Every one of them has false
# positives and false negatives. They exist so that a mis-tagged secret still
# fails closed, not so that tagging can be skipped.
_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "anthropic_api_key",
        re.compile(r"sk-ant-[A-Za-z0-9_\-]{20,}"),
    ),
    (
        "aws_access_key_id",
        re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b"),
    ),
    (
        "github_token",
        re.compile(r"\bgh[pousr]_[A-Za-z0-9]{36,}\b"),
    ),
    (
        "private_key_block",
        re.compile(r"-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----"),
    ),
    (
        "ssn",
        # Excludes the ranges the SSA never issues.
        re.compile(r"\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b"),
    ),
    (
        "card_number",
        re.compile(r"\b(?:\d[ -]?){12,18}\d\b"),
    ),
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


def guard_write(text: str, tier: Sensitivity, sink: Sink) -> None:
    """Fail unless `text` may be written to `sink` at `tier`.

    Call this on the way in to every store. It raises rather than returning a
    boolean so that a forgotten check is a crash, not a silent leak.

    Raises:
        NeverStoreError: the tier is NEVER, or the text contains a never-store
            pattern regardless of its tier.
        SinkNotAllowedError: the tier does not permit this sink.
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
            f"Tagged {tier.value}, but the never-store scan matched."
        )

    if sink not in _ALLOWED[tier]:
        raise SinkNotAllowedError(
            f"Data tagged {tier.value} may not be written to {sink.value}. "
            f"Allowed: {', '.join(sorted(s.value for s in _ALLOWED[tier])) or 'nothing'}."
        )
