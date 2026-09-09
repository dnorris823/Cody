"""The markdown memory system. D8 in `docs/ARCHITECTURE.md`.

One directory tree of markdown under git. A human edits it in any editor; Cody
edits it with the Agent SDK's built-in file tools. Same files, same operations,
no storage layer in between.

This module is the part that must not be bypassed: every write goes through
`Memory.write`, which calls `guard_write` first. Cody's own file tools are
pointed at the same tree, so the guard is not the only path a write can take.
That is a known gap, and `Memory.audit` exists to close it after the fact by
scanning the whole tree before a push.
"""

from __future__ import annotations

import shutil
import subprocess
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import yaml

from cody.classification import Finding, Sensitivity, guard_write, scan_for_never_store

__all__ = ["Memory", "Note", "OutsideMemoryError"]


class OutsideMemoryError(Exception):
    """Raised when a path would escape the memory root."""


@dataclass(slots=True)
class Note:
    """One markdown file: frontmatter plus body."""

    path: Path
    """Relative to the memory root, such as `people/dominic.md`."""

    body: str
    meta: dict[str, Any] = field(default_factory=dict)

    @property
    def tier(self) -> Sensitivity:
        """The sensitivity label from frontmatter.

        Defaults to LOCAL. An untagged note should be over-protected rather
        than under-protected.
        """
        raw = self.meta.get("tier")
        if isinstance(raw, str):
            try:
                return Sensitivity(raw)
            except ValueError:
                pass
        return Sensitivity.LOCAL

    def render(self) -> str:
        """Serialize back to a markdown file with YAML frontmatter."""
        meta = dict(self.meta)
        meta.setdefault("tier", self.tier.value)
        meta["updated"] = datetime.now(UTC).date().isoformat()
        front = yaml.safe_dump(meta, sort_keys=True, allow_unicode=True).strip()
        return f"---\n{front}\n---\n\n{self.body.strip()}\n"


def _split_frontmatter(text: str) -> tuple[dict[str, Any], str]:
    """Pull YAML frontmatter off the top of a markdown file.

    A file without frontmatter is fine and returns empty metadata. Hand-written
    notes should not need a header to be readable.
    """
    if not text.startswith("---"):
        return {}, text

    parts = text.split("---", 2)
    if len(parts) < 3:
        return {}, text

    try:
        loaded = yaml.safe_load(parts[1])
    except yaml.YAMLError:
        return {}, text

    if not isinstance(loaded, dict):
        return {}, text
    return loaded, parts[2].lstrip("\n")


class Memory:
    """The memory tree, rooted at a directory."""

    def __init__(self, root: Path) -> None:
        self.root = root.resolve()

    def resolve(self, relative: str | Path) -> Path:
        """Resolve a path inside the tree, or refuse.

        Cody chooses these paths, and a model can be talked into a traversal.
        Everything lands under the root or raises.
        """
        candidate = (self.root / Path(relative)).resolve()
        if candidate != self.root and self.root not in candidate.parents:
            raise OutsideMemoryError(f"{relative!r} resolves outside the memory root")
        return candidate

    def read(self, relative: str | Path) -> Note:
        """Read one note."""
        path = self.resolve(relative)
        meta, body = _split_frontmatter(path.read_text(encoding="utf-8"))
        return Note(path=Path(relative), body=body, meta=meta)

    def write(self, note: Note) -> Path:
        """Write one note, after the never-store guard.

        Guards the body and the metadata together. A secret pasted into a
        frontmatter field is still a secret on GitHub tomorrow.
        """
        rendered = note.render()
        guard_write(rendered, note.tier)

        path = self.resolve(note.path)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(rendered, encoding="utf-8")
        return path

    def paths(self, pattern: str = "**/*.md") -> list[Path]:
        """Every note matching a glob, relative to the root, sorted.

        Not named `list`. A method by that name shadows the builtin inside the
        class body, and every `list[Path]` annotation below it silently becomes
        a reference to the method.
        """
        return sorted(p.relative_to(self.root) for p in self.root.glob(pattern) if p.is_file())

    def audit(self) -> dict[Path, list[Finding]]:
        """Scan the whole tree for never-store patterns.

        `Memory.write` is not the only way a file gets here. Cody edits the tree
        with its own file tools, and a human edits it by hand. This runs before
        the nightly push so that a secret that arrived some other way is caught
        before it leaves the house.

        Returns a mapping of relative path to findings. Empty means clean.
        """
        found: dict[Path, list[Finding]] = {}
        for relative in self.paths():
            text = (self.root / relative).read_text(encoding="utf-8", errors="replace")
            findings = scan_for_never_store(text)
            if findings:
                found[relative] = findings
        return found

    # Git. The memory tree is a repo so that history is free and the nightly
    # push is one command. See D9.

    def _git(self, *args: str) -> subprocess.CompletedProcess[str]:
        git = shutil.which("git")
        if git is None:
            raise RuntimeError("git is not on PATH")
        return subprocess.run(  # noqa: S603  # fixed argv, no shell, args are not user input
            [git, *args],
            cwd=self.root,
            capture_output=True,
            text=True,
            check=True,
        )

    def is_dirty(self) -> bool:
        """True when the tree has uncommitted changes."""
        return bool(self._git("status", "--porcelain").stdout.strip())

    def commit(self, message: str) -> bool:
        """Stage everything and commit. Returns False when there was nothing to do."""
        if not self.is_dirty():
            return False
        self._git("add", "-A")
        self._git("commit", "-m", message)
        return True

    def push(self) -> None:
        """Push to the configured remote.

        Under D9 this remote is a private GitHub repository and the contents are
        plaintext. Run `audit` first. The caller is responsible for that, and
        `cody.backup` does it.
        """
        self._git("push")
