"""Pushing briefs to phones. D12 in `docs/ARCHITECTURE.md`.

ntfy, self-hosted on the box and reachable on the tailnet. The content stays
inside the house and there is no per-message cost.

A brief that waits in a chat window is a pull. The family-facing document
promises "you do not have to remember to check anything", and only a push
delivers that.
"""

from __future__ import annotations

import logging

import httpx

__all__ = ["push"]

logger = logging.getLogger(__name__)


def push(
    base_url: str,
    topic: str,
    title: str,
    body: str,
    *,
    timeout: float = 10.0,
) -> bool:
    """Send one notification. Returns False on failure rather than raising.

    A failed push should not take down the sweep that produced the brief. The
    brief is already written to disk by then, so the content is not lost, and
    the box is unattended.
    """
    try:
        response = httpx.post(
            f"{base_url.rstrip('/')}/{topic}",
            content=body.encode("utf-8"),
            headers={"Title": title, "Markdown": "yes"},
            timeout=timeout,
        )
        response.raise_for_status()
    except httpx.HTTPError:
        logger.exception("push to topic %s failed", topic)
        return False
    return True
