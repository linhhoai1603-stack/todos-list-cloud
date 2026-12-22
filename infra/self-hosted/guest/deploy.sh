#!/usr/bin/env bash
set -euo pipefail
cd /opt/todo
[[ $# == 2 ]] || exit 2
pattern='^ghcr\.io/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$'
[[ $1 =~ $pattern && $2 =~ $pattern ]] || exit 2
registry=$(cat deploy-registry)
[[ ${1%@*} == "$registry-backend" && ${2%@*} == "$registry-frontend" ]] || exit 2
exec 9>.deploy.lock
flock 9
umask 077
candidate=$(mktemp)
trap 'rm -f "$candidate"' EXIT
printf 'BACKEND_IMAGE=%s\nFRONTEND_IMAGE=%s\n' "$1" "$2" > "$candidate"
compose=(docker compose --env-file .env)
desired=("${compose[@]}" --env-file "$candidate" -f app.yml)
"${desired[@]}" pull
probe() {
  for attempt in {1..30}; do
    if curl -fsS --max-time 3 http://192.168.56.20:8080/health >/dev/null &&
       curl -fsS --max-time 3 http://192.168.56.20:8080/ >/dev/null; then return 0; fi
    sleep 2
  done
  return 1
}
running_image() {
  local container
  container=$("${desired[@]}" ps -q "$1")
  [[ -n $container && $(docker inspect --format '{{.Config.Image}}' "$container") == "$2" ]]
}
if "${desired[@]}" up -d --no-build && probe &&
   running_image backend "$1" && running_image frontend "$2"; then
  mv "$candidate" current.env
  exit 0
fi
echo 'Deployment failed. Restoring previous containers when possible.' >&2
if [[ -s current.env ]]; then
  "${compose[@]}" --env-file current.env -f app.yml up -d --no-build && probe
else
  "${compose[@]}" -f app.yml up -d --no-build && probe
fi
exit 1
