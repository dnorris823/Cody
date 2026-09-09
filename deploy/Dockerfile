# Python 3.12 matches Ubuntu Server 24.04 LTS, which D3 picks for the host.
FROM python:3.12-slim

# git, because the memory tree is a repo and cody-backup drives it directly.
# nodejs, because the Claude Agent SDK runs the Claude Code CLI as a subprocess.
# Without the CLI the SDK raises CLINotFoundError at the first query.
RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates curl gnupg \
    && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && npm install -g @anthropic-ai/claude-code \
    && apt-get purge -y curl gnupg \
    && apt-get autoremove -y \
    && rm -rf /var/lib/apt/lists/*

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY pyproject.toml README.md ./
COPY src/ ./src/

RUN pip install --no-cache-dir . \
    && useradd --uid 10001 --create-home --shell /usr/sbin/nologin cody

USER 10001:10001

# No ENTRYPOINT. The image serves cody-sweep and cody-backup, and compose picks.
CMD ["cody-sweep"]
