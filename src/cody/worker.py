"""The doing half. Nobody asks it to run.

A systemd timer wakes this. It reads the calendar and the memory store, finds
what needs saying, and sends one short message. The plan is specific about why
the timer beats cron: `Persistent=true` catches up a run that was missed while
the box was down.

This is the entry point and nothing more so far. D6 in `docs/PLAN.md` proposes
the split stack but is not settled, so the digest itself is not written yet.
Phase 0 settles D6. Do not implement the digest around a different architecture
without settling D6 first.
"""

from __future__ import annotations

import logging
import sys

from cody.config import Settings, load_settings

logger = logging.getLogger(__name__)


def run(settings: Settings) -> int:
    """Run one pass. Returns a process exit code.

    One pass, not a loop. The timer owns the schedule, so a run that hangs
    fails one digest rather than wedging a daemon.
    """
    logger.info(
        "worker starting: model=%s timezone=%s digest_hour=%02d",
        settings.model,
        settings.timezone,
        settings.digest_hour,
    )
    logger.error(
        "No digest implemented yet. D6 is proposed, not settled. See docs/PLAN.md, Phase 0."
    )
    return 1


def main() -> int:
    """Console entry point, installed as `cody-worker`."""
    settings = load_settings()
    logging.basicConfig(
        level=settings.log_level,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    return run(settings)


if __name__ == "__main__":
    sys.exit(main())
