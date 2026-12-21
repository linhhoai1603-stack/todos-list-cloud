variable "enable_github_cd" {
  type    = bool
  default = false
}
variable "github_oidc_provider_arn" {
  type    = string
  default = null
}

resource "aws_iam_openid_connect_provider" "github" {
  count          = (var.enable_github_cd || var.enable_github_ci) && var.github_oidc_provider_arn == null ? 1 : 0
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

resource "aws_iam_role" "github" {
  count              = var.enable_github_cd ? 1 : 0
  name               = "${local.name}-github"
  assume_role_policy = local.github_trust
}

resource "aws_iam_role_policy" "release" {
  count = var.enable_github_cd ? 1 : 0
  role  = aws_iam_role.github[0].id
  name  = "ReleaseTodo"
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["ecr:GetAuthorizationToken", "ecs:DescribeTaskDefinition", "ecs:RegisterTaskDefinition"]
        Resource = "*"
      },
      {
        Effect   = "Allow"
        Action   = ["ecr:DescribeRepositories", "ecr:BatchGetImage", "ecr:BatchCheckLayerAvailability", "ecr:GetDownloadUrlForLayer", "ecr:InitiateLayerUpload", "ecr:UploadLayerPart", "ecr:CompleteLayerUpload", "ecr:PutImage"]
        Resource = [for repo in var.repositories : "arn:aws:ecr:${var.region}:${var.account_id}:repository/${repo}"]
      },
      {
        Effect   = "Allow"
        Action   = ["ecs:DescribeServices", "ecs:UpdateService"]
        Resource = [for app in keys(local.ports) : "arn:aws:ecs:${var.region}:${var.account_id}:service/${local.name}/${local.name}-${app}"]
      },
      {
        Effect    = "Allow"
        Action    = "iam:PassRole"
        Resource  = concat([aws_iam_role.task.arn], [for role in aws_iam_role.execution : role.arn])
        Condition = { StringEquals = { "iam:PassedToService" = "ecs-tasks.amazonaws.com" } }
      }
    ]
  })
}

output "github_role_arn" {
  value = one(aws_iam_role.github[*].arn)
}

variable "enable_github_ci" {
  type    = bool
  default = false
}
locals {
  github_trust = (var.enable_github_ci || var.enable_github_cd) ? jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = var.github_oidc_provider_arn != null ? var.github_oidc_provider_arn : aws_iam_openid_connect_provider.github[0].arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = { StringEquals = {
        "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
        "token.actions.githubusercontent.com:sub" = "repo:linhhoai1603-stack@272106897/todos-list-cloud@1505155927:ref:refs/heads/main"
      } }
    }]
  }) : null
}
resource "aws_iam_role" "publisher" {
  count              = var.enable_github_ci ? 1 : 0
  name               = "${local.name}-publisher"
  assume_role_policy = local.github_trust
}
resource "aws_iam_role_policy" "publish" {
  count = var.enable_github_ci ? 1 : 0
  role  = aws_iam_role.publisher[0].id
  name  = "PublishTodo"
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["ecr:GetAuthorizationToken"]
        Resource = "*"
      },
      {
        Effect   = "Allow"
        Action   = ["ecr:DescribeRepositories", "ecr:BatchGetImage", "ecr:BatchCheckLayerAvailability", "ecr:GetDownloadUrlForLayer", "ecr:InitiateLayerUpload", "ecr:UploadLayerPart", "ecr:CompleteLayerUpload", "ecr:PutImage"]
        Resource = [for repo in var.repositories : "arn:aws:ecr:${var.region}:${var.account_id}:repository/${repo}"]
      }
    ]
  })
}

