"""The doing half. Nobody asks it to run.

One systemd timer fires this every fifteen minutes. It reads every routine file,
runs the ones that are due, and stops. One pass per firing, not a daemon, so a
run that hangs loses one routine rather than wedging a long-lived process.

`Persistent=true` on the timer catches up a sweep missed while the box was down,
which is why the plan prefers timers to cron.
"""

from __future__ import annotations

import asyncio
import logging
import sys
from datetime import UTC, datetime

from cody.agent import run
from cody.config import Settings, load_settings
from cody.notify import push
from cody.routines import Routine, RoutineState, due_routines, load_routines

logger = logging.getLogger(__name__)


async def run_one(routine: Routine, settings: Settings) -> None:
    """Run a single routine and deliver whatever it produced."""
    logger.info("running routine %s", routine.name)
    result = await run(routine.prompt, settings)

    logger.info(
        "routine %s finished: %d turns, %s",
        routine.name,
        result.turns,
        f"${result.cost_usd:.4f}" if result.cost_usd is not None else "cost unknown",
    )

    if not result.text:
        logger.info("routine %s produced nothing to say", routine.name)
        return

    settings.briefs_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(UTC).strftime("%Y-%m-%dT%H%M")
    written = settings.briefs_dir / f"{stamp}-{routine.name}.md"
    written.write_text(result.text, encoding="utf-8")

    # Written to disk before pushing, so a failed push loses the notification
    # and not the brief.
    for person in routine.audience:
        push(settings.ntfy_url, person, title=routine.name, body=result.text)


async def sweep(settings: Settings) -> int:
    """One pass. Returns the number of routines run."""
    routines = load_routines(settings.routines_dir)
    state = RoutineState(settings.routine_state_file)
    due = due_routines(routines, state, settings.timezone)

    logger.info("%d routines loaded, %d due", len(routines), len(due))

    for routine in due:
        try:
            await run_one(routine, settings)
        except Exception:
            # One bad routine must not stop the others. The box is unattended
            # and there is nobody to restart the sweep.
            logger.exception("routine %s failed", routine.name)
        finally:
            # Marked either way. A routine that fails every run should not
            # retry every fifteen minutes and bill for it.
            state.mark_run(routine.name, datetime.now(UTC))

    state.save()
    return len(due)


def main() -> int:
    """Console entry point, installed as `cody-sweep`."""
    settings = load_settings()
    logging.basicConfig(
        level=settings.log_level,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    asyncio.run(sweep(settings))
    return 0


if __name__ == "__main__":
    sys.exit(main())
