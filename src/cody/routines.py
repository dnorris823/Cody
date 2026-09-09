"""Routines. D13 in `docs/ARCHITECTURE.md`.

A routine is a markdown file with YAML frontmatter, living in
`memory/routines/`. One timer sweeps them all every fifteen minutes and runs
whichever are due.

That indirection is the whole point of requirement 4. Adding a job is writing a
file, so Cody can write one itself when asked to keep doing something it just
did. Nothing is redeployed and nothing needs root.

```markdown
---
name: morning-brief
schedule: "0 6 * * *"
audience: [dominic]
enabled: true
---

Read today's calendar and the last three days of the log. Write a short brief.
```

Last-run state lives outside the memory tree on purpose. Writing a timestamp
every fifteen minutes into a git repo would bury the family's actual edits under
machine noise.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from croniter import croniter

from cody.memory import _split_frontmatter

__all__ = ["Routine", "RoutineState", "due_routines", "load_routines"]

logger = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class Routine:
    """One scheduled job, parsed from a markdown file."""

    name: str
    schedule: str
    """A cron expression, read in the household timezone."""

    prompt: str
    """The body of the file. What Cody is asked to do."""

    path: Path
    audience: tuple[str, ...] = ()
    enabled: bool = True

    def next_after(self, moment: datetime) -> datetime:
        """When this routine is next due after `moment`."""
        return croniter(self.schedule, moment).get_next(datetime)


def load_routines(directory: Path) -> list[Routine]:
    """Read every routine file in a directory.

    A malformed file is skipped and logged rather than raised. One bad routine
    should not stop the other five from running, and the box is unattended.
    """
    routines: list[Routine] = []
    if not directory.is_dir():
        return routines

    for path in sorted(directory.glob("*.md")):
        meta, body = _split_frontmatter(path.read_text(encoding="utf-8"))

        name = str(meta.get("name") or path.stem)
        schedule = meta.get("schedule")
        if not isinstance(schedule, str) or not croniter.is_valid(schedule):
            logger.warning("routine %s: missing or invalid schedule, skipped", path.name)
            continue

        audience = meta.get("audience") or []
        if isinstance(audience, str):
            audience = [audience]

        routines.append(
            Routine(
                name=name,
                schedule=schedule,
                prompt=body.strip(),
                path=path,
                audience=tuple(str(person) for person in audience),
                enabled=bool(meta.get("enabled", True)),
            )
        )
    return routines


class RoutineState:
    """Last-run times, kept as JSON outside the memory tree."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self._last: dict[str, str] = {}
        if path.is_file():
            try:
                loaded = json.loads(path.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                logger.warning("routine state at %s is unreadable, starting fresh", path)
            else:
                if isinstance(loaded, dict):
                    self._last = {str(k): str(v) for k, v in loaded.items()}

    def last_run(self, name: str) -> datetime | None:
        raw = self._last.get(name)
        if raw is None:
            return None
        try:
            return datetime.fromisoformat(raw)
        except ValueError:
            return None

    def mark_run(self, name: str, moment: datetime) -> None:
        self._last[name] = moment.isoformat()

    def save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps(self._last, indent=2, sort_keys=True), encoding="utf-8")


def due_routines(
    routines: list[Routine],
    state: RoutineState,
    timezone: str,
    now: datetime | None = None,
) -> list[Routine]:
    """Which routines should run on this sweep.

    A routine is due when its next scheduled time after the last run has passed.
    A routine that has never run is due at its next scheduled time and not
    immediately, so that adding a file at 2 p.m. does not fire a 6 a.m. brief
    the moment it is saved.
    """
    zone = ZoneInfo(timezone)
    moment = (now or datetime.now(UTC)).astimezone(zone)

    due: list[Routine] = []
    for routine in routines:
        if not routine.enabled:
            continue

        last = state.last_run(routine.name)
        if last is None:
            state.mark_run(routine.name, moment)
            logger.info("routine %s is new, first run at its next due time", routine.name)
            continue

        if routine.next_after(last.astimezone(zone)) <= moment:
            due.append(routine)
    return due
