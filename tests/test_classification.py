"""Tests for the write-path guard.

Every value here is invented. No family data goes in this repository, including
in fixtures. See D7 in `docs/PLAN.md`.
"""

from __future__ import annotations

import pytest

from cody.classification import (
    NeverStoreError,
    Sensitivity,
    Sink,
    SinkNotAllowedError,
    guard_write,
    scan_for_never_store,
)


class TestNeverTier:
    def test_never_tier_is_refused_outright(self) -> None:
        with pytest.raises(NeverStoreError):
            guard_write("anything at all", Sensitivity.NEVER, Sink.POSTGRES)

    def test_never_tier_is_refused_even_for_the_encrypted_backup(self) -> None:
        with pytest.raises(NeverStoreError):
            guard_write("anything at all", Sensitivity.NEVER, Sink.ENCRYPTED_BACKUP)


class TestSinkRules:
    def test_local_reaches_postgres(self) -> None:
        guard_write("Dentist moved to Thursday", Sensitivity.LOCAL, Sink.POSTGRES)

    def test_local_reaches_the_encrypted_backup(self) -> None:
        guard_write("Dentist moved to Thursday", Sensitivity.LOCAL, Sink.ENCRYPTED_BACKUP)

    def test_local_never_reaches_a_plaintext_remote(self) -> None:
        with pytest.raises(SinkNotAllowedError, match="remote_plaintext"):
            guard_write("Dentist moved to Thursday", Sensitivity.LOCAL, Sink.REMOTE_PLAINTEXT)

    def test_free_reaches_everything(self) -> None:
        for sink in Sink:
            guard_write("Buy dog food and coffee", Sensitivity.FREE, sink)


class TestNeverStoreScan:
    @pytest.mark.parametrize(
        ("kind", "text"),
        [
            ("anthropic_api_key", "sk-ant-api03-AAAABBBBCCCCDDDDEEEEFFFFGGGG"),
            ("aws_access_key_id", "AKIAIOSFODNN7EXAMPLE"),
            ("github_token", "ghp_" + "A" * 36),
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
            guard_write("the wifi password: hunter2", Sensitivity.FREE, Sink.POSTGRES)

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
        ]:
            assert scan_for_never_store(text) == []

    def test_a_long_number_that_fails_luhn_is_not_a_card(self) -> None:
        """Order numbers and tracking numbers are long but not cards."""
        assert scan_for_never_store("order 1234567890123456") == []
