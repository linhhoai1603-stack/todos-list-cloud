#!/bin/sh
set -eu
set -o pipefail
umask 077
export PGCONNECT_TIMEOUT=8
backup() {
  if [ ! -f /repository/config ]; then restic init; fi
  restic backup --host daylist --tag postgres --stdin-filename todos.dump \
    --stdin-from-command -- pg_dump --format=custom --no-password
  restic check
  touch /tmp/last-backup
}
restore() {
  snapshot=$1
  dest=$2
  case "$snapshot" in latest) ;; *[!a-f0-9]*|'') exit 2 ;; esac
  echo "$dest" | grep -Eq '^daylist_restore_[a-z0-9_]{1,32}$' || exit 2
  # createdb fails on name collisions. Never overwrite or drop an existing database.
  createdb --maintenance-db=postgres "$dest"
  restic dump --host daylist --tag postgres "$snapshot" /todos.dump |
    pg_restore --exit-on-error --single-transaction -d "$dest"
  psql -X -v ON_ERROR_STOP=1 -d "$dest" -c 'SELECT count(*) AS migrations FROM _sqlx_migrations WHERE success; SELECT count(*) AS tasks FROM todos;'
}
case "${1:-}" in
  schedule)
    while :; do
      backup
      sleep "${BACKUP_INTERVAL_SECONDS:-86400}"
    done ;;
  now) backup ;;
  list) restic snapshots --host daylist --tag postgres ;;
  check) restic check --read-data ;;
  restore) restore "${2:?snapshot ID or latest}" "${3:?new database name}" ;;
  *) echo "Use schedule, now, list, check or restore SNAPSHOT daylist_restore_NAME" >&2; exit 2 ;;
esac
