#!/usr/bin/env bash
set -euo pipefail
# Tag the same manifest for an unchanged service, never rebuild for promotion.
for app in backend frontend; do
  repo=todo-backend-rust
  if [[ $app == frontend ]]; then repo=todo-frontend-react; fi
  tree="src-$(git rev-parse "HEAD:$app")"
  existing=$(aws ecr batch-get-image --repository-name "$repo" --image-ids "imageTag=$GITHUB_SHA" "imageTag=$tree" --output json)
  if jq -e --arg sha "$GITHUB_SHA" 'any(.images[]; .imageId.imageTag == $sha)' <<< "$existing" >/dev/null; then
    mode=reuse
  elif jq -e --arg tree "$tree" 'any(.images[]; .imageId.imageTag == $tree)' <<< "$existing" >/dev/null; then
    manifest=$(jq -r --arg tree "$tree" '.images[] | select(.imageId.imageTag == $tree) | .imageManifest' <<< "$existing")
    aws ecr put-image --repository-name "$repo" --image-tag "$GITHUB_SHA" --image-manifest "$manifest" >/dev/null
    mode=reuse
  else
    mode=build
  fi
  echo "$app=$mode" >> "$GITHUB_OUTPUT"
done
