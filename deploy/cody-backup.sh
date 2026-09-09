#!/usr/bin/env bash
# Dump Postgres to a file, then back the file up.
#
# Never point restic at a live database directory. That snapshot restores as a
# corrupt database, and you find out during the outage.
#
# Install to /usr/local/bin/cody-backup.sh, mode 0755, root-owned. Credentials
# come from /etc/cody/restic.env via the systemd unit, never from this file.
set -euo pipefail

BACKUP_DIR=${BACKUP_DIR:-/var/backups/cody}
COMPOSE_DIR=${COMPOSE_DIR:-/opt/cody/deploy}

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

docker compose --project-directory "$COMPOSE_DIR" exec -T postgres \
    pg_dump -U cody -Fc cody >"$BACKUP_DIR/cody.dump.tmp"
mv "$BACKUP_DIR/cody.dump.tmp" "$BACKUP_DIR/cody.dump"

restic backup "$BACKUP_DIR" /etc/cody
restic forget --keep-daily 7 --keep-weekly 4 --keep-monthly 12 --prune

# A backup nobody has restored is a belief about a backup. The monthly restore
# test is a calendar event, not a line in this script, because it has to be
# watched by a person. See Phase 4.
restic check --read-data-subset=10%
