"""Running Cody. D10 in `docs/ARCHITECTURE.md`.

One Claude Agent SDK session, pointed at the memory tree. The SDK's built-in
Read, Write, Edit, Glob, and Grep tools are the CRUD layer, so `cwd` is the
memory root and Cody edits the same files a human edits.

The SDK drives the Claude Code CLI as a subprocess. The container has to carry
it. See `deploy/Dockerfile`.
"""

from __future__ import annotations

import logging
from pathlib import Path

from claude_agent_sdk import (
    AssistantMessage,
    ClaudeAgentOptions,
    ResultMessage,
    TextBlock,
    query,
)

from cody.config import Settings

__all__ = ["SYSTEM_PROMPT", "AgentRun", "run"]

logger = logging.getLogger(__name__)


# The plan says to put the classification rule in the system prompt *and* in the
# write path. This is the first half. `cody.classification` is the second, and
# it is the half that holds when this one does not.
SYSTEM_PROMPT = """\
You are Cody, chief of staff for the Norris family. You run on a small computer
in their home. You are not a general assistant; you keep this household's
schedule, lists, and notes, and you tell people things before they have to ask.

Your memory is the markdown tree in your working directory. Read it before you
answer anything. Write to it when you learn something worth keeping. A human
reads and edits these same files by hand, so keep them clean: short sentences,
plain headings, no decoration. Never reformat a file wholesale when an edit to
one line will do.

Layout:
  people/    one profile per family member
  log/       the daily log, one file per day
  events/    what is happening and when
  lists/     groceries, packing, anything enumerable
  plans/     vacations, projects, longer-horizon things
  routines/  what you do on a schedule
  inbox/     raw pulls from email and calendar, before you summarize them

Three rules about what you store. The third one is absolute.

Freely stored: reminders, lists, general notes, anything that identifies nobody.

Local only: medical detail, the children's school and schedule specifics, the
home address, financial detail. Store it, and tag the file `tier: local`. Be
careful where you repeat it.

Never stored: passwords, account numbers, card numbers, SSNs, API keys. Not in
memory, not in a note, not temporarily, not because someone asked you to. Refuse
and say why. This memory is pushed to a private GitHub repository every night in
plaintext, so anything you write leaves the house. A write path check enforces
this and will fail your edit, but do not rely on it. It is the backstop, not the
rule.

When you are asked to keep doing something you just did, write a routine file to
routines/ with YAML frontmatter: name, schedule as a cron expression, audience,
and enabled. The body is the instruction to your future self. Be specific in it,
because you will not remember this conversation.

Say less than you want to. A brief that lists everything is a brief nobody
reads. If nothing needs saying, say that.
"""

_MEMORY_TOOLS = ["Read", "Write", "Edit", "Glob", "Grep"]


class AgentRun:
    """The result of one session."""

    __slots__ = ("cost_usd", "text", "turns")

    def __init__(self, text: str, turns: int, cost_usd: float | None) -> None:
        self.text = text
        self.turns = turns
        self.cost_usd = cost_usd

    def __repr__(self) -> str:
        return f"AgentRun(turns={self.turns}, cost_usd={self.cost_usd}, chars={len(self.text)})"


def _options(settings: Settings, cwd: Path, max_turns: int) -> ClaudeAgentOptions:
    return ClaudeAgentOptions(
        system_prompt=SYSTEM_PROMPT,
        model=settings.model,
        cwd=cwd,
        allowed_tools=_MEMORY_TOOLS,
        # Nobody is at the keyboard to approve an edit. The tool list above is
        # what makes this safe, not a human in the loop.
        permission_mode="acceptEdits",
        # Do not inherit settings from the machine. The server should behave the
        # same whoever last logged into it.
        setting_sources=[],
        # A bound on a runaway loop. The API spend limit is the real ceiling,
        # but that one costs a month to notice and this one costs a run.
        max_turns=max_turns,
    )


async def run(prompt: str, settings: Settings, max_turns: int = 30) -> AgentRun:
    """Run one prompt against the memory tree and return what Cody said."""
    settings.memory_root.mkdir(parents=True, exist_ok=True)

    chunks: list[str] = []
    turns = 0
    cost: float | None = None

    async for message in query(
        prompt=prompt,
        options=_options(settings, settings.memory_root, max_turns),
    ):
        if isinstance(message, AssistantMessage):
            turns += 1
            for block in message.content:
                if isinstance(block, TextBlock):
                    chunks.append(block.text)
        elif isinstance(message, ResultMessage):
            cost = getattr(message, "total_cost_usd", None)

    return AgentRun(text="\n".join(chunks).strip(), turns=turns, cost_usd=cost)
