"""Tests for routine loading and scheduling. D13."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from cody.routines import RoutineState, due_routines, load_routines

ZONE = "America/Los_Angeles"


def write_routine(
    directory: Path, name: str, frontmatter: str, body: str = "Do the thing."
) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    (directory / f"{name}.md").write_text(f"---\n{frontmatter}\n---\n\n{body}\n", encoding="utf-8")


class TestLoading:
    def test_a_routine_parses(self, tmp_path: Path) -> None:
        write_routine(
            tmp_path,
            "morning-brief",
            'name: morning-brief\nschedule: "0 6 * * *"\naudience: [dominic]\nenabled: true',
        )
        (routine,) = load_routines(tmp_path)
        assert routine.name == "morning-brief"
        assert routine.audience == ("dominic",)
        assert routine.enabled
        assert routine.prompt == "Do the thing."

    def test_a_single_audience_string_becomes_a_tuple(self, tmp_path: Path) -> None:
        write_routine(tmp_path, "r", 'schedule: "0 6 * * *"\naudience: dominic')
        (routine,) = load_routines(tmp_path)
        assert routine.audience == ("dominic",)

    def test_the_name_falls_back_to_the_filename(self, tmp_path: Path) -> None:
        write_routine(tmp_path, "weekly-brief", 'schedule: "0 18 * * 0"')
        (routine,) = load_routines(tmp_path)
        assert routine.name == "weekly-brief"

    def test_a_bad_schedule_is_skipped_not_raised(self, tmp_path: Path) -> None:
        """The box is unattended. One bad file must not stop the others."""
        write_routine(tmp_path, "broken", "schedule: not-a-cron-expression")
        write_routine(tmp_path, "fine", 'schedule: "0 6 * * *"')
        assert [r.name for r in load_routines(tmp_path)] == ["fine"]

    def test_a_missing_schedule_is_skipped(self, tmp_path: Path) -> None:
        write_routine(tmp_path, "nosched", "audience: [dominic]")
        assert load_routines(tmp_path) == []

    def test_a_missing_directory_is_not_an_error(self, tmp_path: Path) -> None:
        assert load_routines(tmp_path / "nope") == []


class TestDue:
    @pytest.fixture
    def state(self, tmp_path: Path) -> RoutineState:
        return RoutineState(tmp_path / "state.json")

    def test_a_new_routine_does_not_fire_immediately(
        self, tmp_path: Path, state: RoutineState
    ) -> None:
        """Saving a 6 a.m. brief at 2 p.m. should not fire a brief at 2 p.m."""
        write_routine(tmp_path, "morning-brief", 'schedule: "0 6 * * *"')
        routines = load_routines(tmp_path)
        afternoon = datetime(2026, 9, 9, 14, 0, tzinfo=ZoneInfo(ZONE))

        assert due_routines(routines, state, ZONE, now=afternoon) == []
        assert state.last_run("morning-brief") is not None

    def test_a_routine_fires_once_its_time_has_passed(
        self, tmp_path: Path, state: RoutineState
    ) -> None:
        write_routine(tmp_path, "morning-brief", 'schedule: "0 6 * * *"')
        routines = load_routines(tmp_path)

        state.mark_run("morning-brief", datetime(2026, 9, 8, 6, 0, tzinfo=ZoneInfo(ZONE)))
        next_morning = datetime(2026, 9, 9, 6, 5, tzinfo=ZoneInfo(ZONE))

        assert [r.name for r in due_routines(routines, state, ZONE, now=next_morning)] == [
            "morning-brief"
        ]

    def test_a_routine_does_not_fire_twice_in_one_cycle(
        self, tmp_path: Path, state: RoutineState
    ) -> None:
        """The sweep runs every fifteen minutes. A daily brief runs once."""
        write_routine(tmp_path, "morning-brief", 'schedule: "0 6 * * *"')
        routines = load_routines(tmp_path)

        state.mark_run("morning-brief", datetime(2026, 9, 9, 6, 0, tzinfo=ZoneInfo(ZONE)))
        quarter_past = datetime(2026, 9, 9, 6, 15, tzinfo=ZoneInfo(ZONE))

        assert due_routines(routines, state, ZONE, now=quarter_past) == []

    def test_a_disabled_routine_never_fires(self, tmp_path: Path, state: RoutineState) -> None:
        write_routine(tmp_path, "paused", 'schedule: "0 6 * * *"\nenabled: false')
        routines = load_routines(tmp_path)
        state.mark_run("paused", datetime(2026, 9, 8, 6, 0, tzinfo=ZoneInfo(ZONE)))

        later = datetime(2026, 9, 10, 6, 5, tzinfo=ZoneInfo(ZONE))
        assert due_routines(routines, state, ZONE, now=later) == []

    def test_schedules_are_read_in_the_household_zone_not_utc(
        self, tmp_path: Path, state: RoutineState
    ) -> None:
        write_routine(tmp_path, "morning-brief", 'schedule: "0 6 * * *"')
        routines = load_routines(tmp_path)
        state.mark_run("morning-brief", datetime(2026, 9, 8, 6, 0, tzinfo=ZoneInfo(ZONE)))

        # 06:30 UTC on the 9th is 23:30 on the 8th in Los Angeles, so the 6 a.m.
        # local brief has not come round yet.
        assert (
            due_routines(
                routines, state, ZONE, now=datetime.fromisoformat("2026-09-09T06:30+00:00")
            )
            == []
        )


class TestState:
    def test_state_survives_a_round_trip(self, tmp_path: Path) -> None:
        path = tmp_path / "state.json"
        moment = datetime(2026, 9, 9, 6, 0, tzinfo=ZoneInfo(ZONE))

        first = RoutineState(path)
        first.mark_run("morning-brief", moment)
        first.save()

        assert RoutineState(path).last_run("morning-brief") == moment

    def test_unreadable_state_starts_fresh_rather_than_crashing(self, tmp_path: Path) -> None:
        path = tmp_path / "state.json"
        path.write_text("{not json", encoding="utf-8")
        assert RoutineState(path).last_run("anything") is None
