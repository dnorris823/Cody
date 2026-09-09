"""Tests for the never-store guard.

Every value here is invented. No family data goes in this repository, including
in fixtures. See D9 in `docs/ARCHITECTURE.md`.
"""

from __future__ import annotations

import pytest

from cody.classification import (
    NeverStoreError,
    Sensitivity,
    guard_write,
    scan_for_never_store,
)


class TestNeverTier:
    def test_never_tier_is_refused_outright(self) -> None:
        with pytest.raises(NeverStoreError):
            guard_write("anything at all", Sensitivity.NEVER)

    def test_local_and_free_are_stored(self) -> None:
        guard_write("Dentist moved to Thursday", Sensitivity.LOCAL)
        guard_write("Buy dog food and coffee", Sensitivity.FREE)

    def test_the_default_tier_is_local_not_free(self) -> None:
        """An untagged note should be over-protected, not under-protected."""
        import inspect

        default = inspect.signature(guard_write).parameters["tier"].default
        assert default is Sensitivity.LOCAL


class TestNeverStoreScan:
    @pytest.mark.parametrize(
        ("kind", "text"),
        [
            ("anthropic_api_key", "sk-ant-api03-AAAABBBBCCCCDDDDEEEEFFFFGGGG"),
            ("google_api_key", "AIza" + "B" * 35),
            ("google_oauth_client_secret", "GOCSPX-" + "C" * 24),
            ("aws_access_key_id", "AKIAIOSFODNN7EXAMPLE"),
            ("github_token", "ghp_" + "A" * 36),
            ("json_web_token", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc"),
            ("private_key_block", "-----BEGIN OPENSSH PRIVATE KEY-----"),
            ("ssn", "123-45-6789"),
            ("card_number", "4111 1111 1111 1111"),
            ("credential_assignment", "password: hunter2"),
            ("credential_assignment", "API_KEY=abcdef123456"),
        ],
    )
    def test_secret_shapes_are_found(self, kind: str, text: str) -> None:
        findings = scan_for_never_store(text)
        assert kind in {finding.kind for finding in findings}

    def test_a_mistagged_secret_still_fails_closed(self) -> None:
        """The tag says free. The scan disagrees, and the scan wins."""
        with pytest.raises(NeverStoreError, match="looks like a secret"):
            guard_write("the wifi password: hunter2", Sensitivity.FREE)

    def test_the_refusal_explains_that_memory_leaves_the_house(self) -> None:
        """Under D9 the remote is plaintext, and the message should say so."""
        with pytest.raises(NeverStoreError, match="GitHub"):
            guard_write("password: hunter2", Sensitivity.LOCAL)

    def test_findings_never_carry_the_matched_text(self) -> None:
        findings = scan_for_never_store("card 4111 1111 1111 1111")
        assert findings
        for finding in findings:
            assert "4111" not in finding.redacted()

    def test_ordinary_notes_are_left_alone(self) -> None:
        for text in [
            "Trash goes out tonight",
            "Saturday is open until 4",
            "Registration expires Friday, takes about ten minutes online",
            "Call the insurance people at 8",
            "Soccer practice moved to 5:30 on Thursdays",
        ]:
            assert scan_for_never_store(text) == []

    def test_a_long_number_that_fails_luhn_is_not_a_card(self) -> None:
        """Order numbers and tracking numbers are long but not cards."""
        assert scan_for_never_store("order 1234567890123456") == []
