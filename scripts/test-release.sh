#!/usr/bin/env bash
# Exercise the real deployment script with a simulated AWS CLI. No credentials needed.
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export AWS_REGION=us-east-1 CLUSTER=todoapp-dev GITHUB_SHA=sample PUBLISH_ONLY=false
export GITHUB_STEP_SUMMARY="$tmp/summary" RUN_DIR="$tmp"
export HASH="sha256:$(printf 'a%.0s' {1..64})"
aws() {
  local app=backend
  if [[ "$*" = *frontend* ]]; then app=frontend; fi
  case "$1 $2" in
    "sts get-caller-identity") echo 123456789012 ;;
    "ecr describe-repositories") echo '{}' ;;
    "ecr batch-get-image")
      if [[ $CASE == missing ]]; then echo None; else echo "$HASH"; fi ;;
    "ecs describe-services")
      local revision=old status=COMPLETED
      if [[ -f "$RUN_DIR/$app" ]]; then
        revision=new
        if [[ $CASE == failure ]]; then status=FAILED; fi
      fi
      jq -n --arg arn "$app-$revision" --arg status "$status" '{
        taskDefinition:$arn, status:"ACTIVE", runningCount:1, desiredCount:1, pendingCount:0,
        deployments:[{rolloutState:$status,taskDefinition:$arn}]}'
      ;;
    "ecs describe-task-definition")
      jq -n --arg app "$app" '{runtimePlatform:{cpuArchitecture:"ARM64"},containerDefinitions:[{name:$app,image:"old"}]}' ;;
    "ecs register-task-definition")
      jq -e --arg hash "$HASH" '.containerDefinitions[0].image | endswith($hash)' <<< "$4" >/dev/null || return 1
      echo "$app-new" ;;
    "ecs update-service") touch "$RUN_DIR/$app" ;;
    *) return 1 ;;
  esac
}
export -f aws
for CASE in missing failure success; do
  export CASE
  rm -f "$tmp/backend" "$tmp/frontend"
  result=0
  bash scripts/release.sh >"$tmp/output" || result=$?
  case "$CASE" in
    missing) [[ $result -ne 0 && ! -f "$tmp/backend" ]] ;;
    failure) [[ $result -ne 0 && -f "$tmp/backend" && ! -f "$tmp/frontend" ]] ;;
    success) [[ $result -eq 0 && -f "$tmp/frontend" ]] ;;
  esac
  echo "Verified $CASE"
done
