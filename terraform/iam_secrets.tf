resource "aws_secretsmanager_secret" "connections" {
  name                    = "${local.name}/connections"
  description             = "PostgreSQL and Valkey connection strings for the backend"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret_version" "connections" {
  count                    = var.run_backend ? 1 : 0
  secret_id                = aws_secretsmanager_secret.connections.id
  secret_string_wo_version = var.secret_revision
  secret_string_wo = jsonencode({
    DATABASE_URL = format("postgresql://%s:%s@%s:5432/%s?sslmode=verify-full&sslrootcert=/etc/ssl/certs/rds.pem",
      urlencode(coalesce(var.database_user, data.aws_db_instance.pg.master_username)),
      replace(urlencode(coalesce(var.database_password, "missing")), "+", "%20"),
    data.aws_db_instance.pg.address, urlencode(var.database_name))
    REDIS_URL = "rediss://${local.cache_host}:6379/0"
  })
  lifecycle {
    precondition {
      condition     = try(length(var.database_password) > 0, false)
      error_message = "Provide TF_VAR_database_password through the local helper before enabling the backend."
    }
  }
}

data "aws_iam_policy_document" "tasks" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [var.account_id]
    }
    condition {
      test     = "ArnLike"
      variable = "aws:SourceArn"
      values   = ["arn:aws:ecs:${var.region}:${var.account_id}:*"]
    }
  }
}

resource "aws_iam_role" "execution" {
  for_each           = local.ports
  name               = "${local.name}-${each.key}-execution"
  assume_role_policy = data.aws_iam_policy_document.tasks.json
}
resource "aws_iam_role_policy_attachment" "execution" {
  for_each   = local.ports
  role       = aws_iam_role.execution[each.key].name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}
resource "aws_iam_role_policy" "backend_secrets" {
  role = aws_iam_role.execution["backend"].name
  name = "ReadProjectConnections"
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "secretsmanager:GetSecretValue"
      Resource  = aws_secretsmanager_secret.connections.arn
      Condition = { StringEquals = { "aws:SourceVpce" = aws_vpc_endpoint.interface["secretsmanager"].id } }
    }]
  })
}
# No AWS APIs are required from inside either application.
resource "aws_iam_role" "task" {
  name               = "${local.name}-task"
  assume_role_policy = data.aws_iam_policy_document.tasks.json
}
