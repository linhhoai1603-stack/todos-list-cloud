#!/usr/bin/env bash
# Offline simulation: never call Docker, the runner or a live app.
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export LAB="$work"
sed 's|^cd /opt/todo$|cd "$LAB"|' infra/self-hosted/guest/deploy.sh > "$work/script.sh"
registry=ghcr.io/example/daylist
echo "$registry" > "$work/deploy-registry"
export BACK="$registry-backend@sha256:$(printf 'a%.0s' {1..64})"
export FRONT="$registry-frontend@sha256:$(printf 'b%.0s' {1..64})"
export MODE=ok
docker(){
    echo "$*" >> "$LAB/actions"
    case "$*" in
        "inspect --format "*" backend") echo "$BACK" ;;
        "inspect --format "*" frontend")
            if [[ $MODE == mismatch ]]; then echo wrong; else echo "$FRONT"; fi ;;
        *" ps -q "*) echo "${!#}" ;;
    esac
}
curl(){ [[ $MODE != unavailable ]]; }
sleep(){ :; }
export -f docker curl sleep
if bash "$work/script.sh" "$FRONT" "$BACK"; then exit 1; fi
if bash "$work/script.sh" "ghcr.io/other/daylist-backend@${BACK#*@}" "$FRONT"; then exit 1; fi
[[ ! -f "$work/actions" ]]
bash "$work/script.sh" "$BACK" "$FRONT"
grep -Fqx "BACKEND_IMAGE=$BACK" "$work/current.env"
grep -Fqx "FRONTEND_IMAGE=$FRONT" "$work/current.env"
for MODE in mismatch unavailable; do
    : > "$work/actions"
    if bash "$work/script.sh" "$BACK" "$FRONT"; then exit 1; fi
    grep -Fq -- '--env-file current.env -f app.yml up -d --no-build' "$work/actions"
done
echo 'PASS VMware registry, digest checks, health and rollback'
