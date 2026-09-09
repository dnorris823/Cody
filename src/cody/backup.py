"""The nightly backup. D9 in `docs/ARCHITECTURE.md`.

Commit the memory tree and push it to a private GitHub repository. The contents
are plaintext, which was chosen deliberately so that memory can be read and
edited on github.com.

That choice is why `audit` runs first and why a finding aborts the push. Under
the original D7 a leaked credential in a note stayed in the house. It does not
any more.
"""

from __future__ import annotations

import logging
import sys
from datetime import UTC, datetime

from cody.config import load_settings
from cody.memory import Memory

logger = logging.getLogger(__name__)


def main() -> int:
    """Console entry point, installed as `cody-backup`."""
    settings = load_settings()
    logging.basicConfig(
        level=settings.log_level,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )

    memory = Memory(settings.memory_root)

    findings = memory.audit()
    if findings:
        for path, hits in findings.items():
            logger.error("%s: %s", path, ", ".join(finding.redacted() for finding in hits))
        logger.error(
            "Refusing to push. %d file(s) look like they contain a secret, and "
            "the remote is plaintext. Fix the files, then run again.",
            len(findings),
        )
        return 1

    stamp = datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")
    if not memory.commit(f"Memory as of {stamp}"):
        logger.info("nothing changed today")
        return 0

    memory.push()
    logger.info("pushed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
