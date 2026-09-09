"""Tests for the markdown memory tree.

Every value here is invented.
"""

from __future__ import annotations

from pathlib import Path

import pytest

from cody.classification import NeverStoreError, Sensitivity
from cody.memory import Memory, Note, OutsideMemoryError


@pytest.fixture
def memory(tmp_path: Path) -> Memory:
    return Memory(tmp_path)


class TestRoundTrip:
    def test_a_note_survives_a_write_and_a_read(self, memory: Memory) -> None:
        memory.write(Note(path=Path("lists/groceries.md"), body="- dog food\n- coffee"))
        again = memory.read("lists/groceries.md")
        assert "dog food" in again.body
        assert again.tier is Sensitivity.LOCAL

    def test_frontmatter_is_preserved(self, memory: Memory) -> None:
        memory.write(
            Note(
                path=Path("people/example.md"),
                body="Likes the brief short.",
                meta={"tier": "local", "role": "parent"},
            )
        )
        again = memory.read("people/example.md")
        assert again.meta["role"] == "parent"
        assert again.tier is Sensitivity.LOCAL

    def test_a_file_without_frontmatter_still_reads(self, memory: Memory) -> None:
        """A human writing a note by hand should not need a header."""
        path = memory.root / "notes" / "scratch.md"
        path.parent.mkdir(parents=True)
        path.write_text("just a line", encoding="utf-8")

        note = memory.read("notes/scratch.md")
        assert note.body == "just a line"
        assert note.meta == {}

    def test_write_creates_missing_folders(self, memory: Memory) -> None:
        memory.write(Note(path=Path("plans/hawaii/packing.md"), body="- sunscreen"))
        assert (memory.root / "plans" / "hawaii" / "packing.md").is_file()


class TestGuardIsOnTheWritePath:
    def test_a_secret_in_the_body_is_refused(self, memory: Memory) -> None:
        with pytest.raises(NeverStoreError):
            memory.write(Note(path=Path("notes/wifi.md"), body="password: hunter2"))

    def test_a_secret_in_the_frontmatter_is_refused(self, memory: Memory) -> None:
        """Metadata reaches GitHub too."""
        with pytest.raises(NeverStoreError):
            memory.write(
                Note(
                    path=Path("notes/account.md"),
                    body="nothing here",
                    meta={"note": "AKIAIOSFODNN7EXAMPLE"},
                )
            )

    def test_a_refused_write_leaves_no_file(self, memory: Memory) -> None:
        with pytest.raises(NeverStoreError):
            memory.write(Note(path=Path("notes/wifi.md"), body="password: hunter2"))
        assert not (memory.root / "notes" / "wifi.md").exists()


class TestPathSafety:
    @pytest.mark.parametrize(
        "escape",
        ["../outside.md", "../../etc/passwd", "people/../../outside.md"],
    )
    def test_traversal_is_refused(self, memory: Memory, escape: str) -> None:
        with pytest.raises(OutsideMemoryError):
            memory.resolve(escape)

    def test_an_ordinary_path_resolves(self, memory: Memory) -> None:
        assert memory.resolve("people/example.md").parent.name == "people"


class TestAudit:
    def test_a_clean_tree_audits_clean(self, memory: Memory) -> None:
        memory.write(Note(path=Path("lists/groceries.md"), body="- coffee"))
        assert memory.audit() == {}

    def test_audit_catches_what_the_write_path_missed(self, memory: Memory) -> None:
        """Cody edits this tree with its own file tools, which skip Memory.write.

        The audit before the nightly push is what closes that gap.
        """
        rogue = memory.root / "notes" / "rogue.md"
        rogue.parent.mkdir(parents=True)
        rogue.write_text("token: ghp_" + "A" * 36, encoding="utf-8")

        findings = memory.audit()
        assert Path("notes/rogue.md") in findings
