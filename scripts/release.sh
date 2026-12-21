#!/usr/bin/env bash
set -euo pipefail
: "${AWS_REGION:?}" "${CLUSTER:?}" "${GITHUB_SHA:?}" "${PUBLISH_ONLY:?}"
[[ "$PUBLISH_ONLY" == true || "$PUBLISH_ONLY" == false ]]
account=$(aws sts get-caller-identity --query Account --output text)
registry="$account.dkr.ecr.$AWS_REGION.amazonaws.com"
declare -A repos=([frontend]=todo-frontend-react [backend]=todo-backend-rust)
declare -A images
aws ecr describe-repositories --repository-names "${repos[@]}" >/dev/null
aws ecr get-login-password | docker login --username AWS --password-stdin "$registry"
trap 'docker logout "$registry" >/dev/null' EXIT

for app in backend frontend; do
  repo=${repos[$app]}
  tag="$registry/$repo:$GITHUB_SHA"
  digest() {
    aws ecr batch-get-image --repository-name "$repo" --image-ids "imageTag=$GITHUB_SHA" \
      --query 'images[0].imageId.imageDigest' --output text
  }
  sha=$(digest)
  if [[ "$sha" == None ]]; then
    docker tag "$app:release" "$tag"
    docker push "$tag"
    sha=$(digest)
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
  aws ecs wait services-stable --cluster "$CLUSTER" --services "$service"
  describe | jq -e --arg arn "$new" '
    .taskDefinition == $arn and .runningCount == .desiredCount and .runningCount > 0
    and .deployments[0].rolloutState == "COMPLETED"' >/dev/null
  echo "- $service deployed $new" >> "$GITHUB_STEP_SUMMARY"
done
