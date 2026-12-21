#!/usr/bin/env bash
set -euo pipefail
: "${AWS_REGION:?}" "${CLUSTER:?}" "${GITHUB_SHA:?}" "${PUBLISH_ONLY:?}"
[[ "$PUBLISH_ONLY" == true || "$PUBLISH_ONLY" == false ]]
account=$(aws sts get-caller-identity --query Account --output text)
registry="$account.dkr.ecr.$AWS_REGION.amazonaws.com"
declare -A repos=([frontend]=todo-frontend-react [backend]=todo-backend-rust)
declare -A images
aws ecr describe-repositories --repository-names "${repos[@]}" >/dev/null
if [[ "$PUBLISH_ONLY" == true ]]; then
  aws ecr get-login-password | docker login --username AWS --password-stdin "$registry"
  trap 'docker logout "$registry" >/dev/null' EXIT
fi

for app in backend frontend; do
  repo=${repos[$app]}
  tag="$registry/$repo:$GITHUB_SHA"
  digest() {
    aws ecr batch-get-image --repository-name "$repo" --image-ids "imageTag=$GITHUB_SHA" \
      --query 'images[0].imageId.imageDigest' --output text
  }
  sha=$(digest)
  if [[ "$sha" == None ]]; then
    if [[ "$PUBLISH_ONLY" != true ]]; then
      echo "::error::Missing $tag. Wait for CI to publish this commit."
      exit 1
    fi
    docker tag "$app:release" "$tag"
    docker push "$tag"
    sha=$(digest)
    tree="src-$(git rev-parse "HEAD:$app")"
    manifest=$(aws ecr batch-get-image --repository-name "$repo" --image-ids "imageTag=$GITHUB_SHA" \
      --query 'images[0].imageManifest' --output text)
    aws ecr put-image --repository-name "$repo" --image-tag "$tree" --image-manifest "$manifest" >/dev/null
  fi
  [[ "$sha" =~ ^sha256:[a-f0-9]{64}$ ]]
  images[$app]="$registry/$repo@$sha"
  echo "- $tag ($sha)" >> "$GITHUB_STEP_SUMMARY"
done

if [[ "$PUBLISH_ONLY" == true ]]; then exit 0; fi

for app in backend frontend; do
  service="$CLUSTER-$app"
  describe() {
    aws ecs describe-services --cluster "$CLUSTER" --services "$service" --query 'services[0]'
  }
  current=$(describe)
  jq -e '.status == "ACTIVE" and .desiredCount > 0' <<< "$current" >/dev/null
  old=$(jq -r .taskDefinition <<< "$current")
  definition=$(aws ecs describe-task-definition --task-definition "$old" --query taskDefinition |
    jq -e --arg name "$app" --arg image "${images[$app]}" '
      select(.runtimePlatform.cpuArchitecture == "ARM64" and
        ([.containerDefinitions[] | select(.name == $name)] | length) == 1)
      | (.containerDefinitions[] | select(.name == $name) | .image) = $image
      | del(.taskDefinitionArn,.revision,.status,.requiresAttributes,.compatibilities,
            .registeredAt,.registeredBy,.deregisteredAt)')
  new=$(aws ecs register-task-definition --cli-input-json "$definition" \
    --query taskDefinition.taskDefinitionArn --output text)
  aws ecs update-service --cluster "$CLUSTER" --service "$service" --task-definition "$new" >/dev/null
  echo "Waiting for $service revision ${new##*:}"
  for attempt in {1..60}; do
    state=$(describe)
    if jq -e --arg arn "$new" '
      .taskDefinition == $arn and .runningCount == .desiredCount and .runningCount > 0
      and .pendingCount == 0 and (.deployments | length) == 1
      and .deployments[0].taskDefinition == $arn
      and .deployments[0].rolloutState == "COMPLETED"' <<< "$state" >/dev/null; then
      break
    fi
    jq -r '.deployments[] | [.status,.rolloutState,.runningCount,.taskDefinition] | @tsv' <<< "$state"
    if (( attempt == 60 )) || jq -e --arg arn "$new" '
      any(.deployments[]; .taskDefinition == $arn and .rolloutState == "FAILED")' <<< "$state" >/dev/null; then
      echo "::error::$service failed to stabilize on $new"
      exit 1
    fi
    sleep 15
  done
  echo "- $service deployed $new" >> "$GITHUB_STEP_SUMMARY"
done
