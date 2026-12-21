[CmdletBinding()]
param(
    [ValidateSet("frontend","backend")] [string]$Service,
    [Parameter(Mandatory)] [ValidatePattern('^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$')] [string]$Tag
)
$ErrorActionPreference = "Stop"
function Assert-Succeeded {
    if ($LASTEXITCODE -ne 0) { throw "Command failed with exit code $LASTEXITCODE" }
}
if (-not $Service) { throw 'Set -Service frontend or backend' }
$repositories = node "$PSScriptRoot/tf.mjs" output -json repositories | ConvertFrom-Json
Assert-Succeeded
$repo = $repositories.$Service
if ($repo -notmatch '^([0-9]{12})\.dkr\.ecr\.([a-z0-9-]+)\.amazonaws\.com/(.+)$') { throw "Unexpected ECR URL" }
$account, $region, $name = $Matches[1], $Matches[2], $Matches[3]
$registry = $repo.Split('/')[0]
$identity = aws sts get-caller-identity --region $region --query Account --output text
Assert-Succeeded
if ($identity -ne $account) { throw 'Check the active AWS account.' }
$image = "${repo}:$Tag"
$context = Join-Path (Split-Path $PSScriptRoot -Parent) $Service
$buildArgs = if ($Service -eq "frontend") {
    @("--build-arg", "VITE_API_URL=/api")
} else {
    @("-f", (Join-Path $context "Dockerfile.arm64"))
}
docker buildx build --platform linux/arm64 --provenance=false --load -t $image @buildArgs $context
Assert-Succeeded
aws ecr get-login-password --region $region | docker login --username AWS --password-stdin $registry
Assert-Succeeded
docker push $image
Assert-Succeeded
aws ecr describe-images --repository-name $name --image-ids "imageTag=$Tag" --region $region --query 'imageDetails[0].imageDigest'
Assert-Succeeded
