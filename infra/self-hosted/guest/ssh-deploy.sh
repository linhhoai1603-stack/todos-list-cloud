#!/usr/bin/env bash
set -euo pipefail
read -r backend frontend extra <<< "${SSH_ORIGINAL_COMMAND:-}"
pattern='^ghcr\.io/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$'
[[ -z $extra && $backend =~ $pattern && $frontend =~ $pattern ]] || exit 2
exec sudo -n /opt/todo/deploy.sh "$backend" "$frontend"
