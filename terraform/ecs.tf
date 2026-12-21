resource "aws_ecs_cluster" "app" {
  name = local.name
}
locals {
  enabled = { frontend = var.run_frontend, backend = var.run_backend }
  tags    = { frontend = coalesce(var.frontend_tag, var.image_tag), backend = var.image_tag }
}
variable "frontend_tag" {
  type    = string
  default = null
}

data "aws_ecr_image" "release" {
  for_each        = { for k, enabled in local.enabled : k => local.tags[k] if enabled }
  repository_name = var.repositories[each.key]
  image_tag       = each.value
  depends_on      = [module.ecr]
}

module "service" {
  for_each    = local.ports
  source      = "./modules/service"
  region      = var.region
  name        = "${local.name}-${each.key}"
  cluster     = aws_ecs_cluster.app.arn
  container   = each.key
  port        = each.value
  target      = aws_lb_target_group.app[each.key].arn
  image       = local.enabled[each.key] ? "${local.registry_urls[each.key]}@${data.aws_ecr_image.release[each.key].image_digest}" : "${local.registry_urls[each.key]}:${local.tags[each.key]}"
  enabled     = local.enabled[each.key]
  replicas    = var.environment == "production" ? 2 : 1
  alarm_names = [for alarm in aws_cloudwatch_metric_alarm.release : alarm.alarm_name]
  traffic = var.blue_green ? {
    alternate = aws_lb_target_group.green[each.key].arn
    rule      = aws_lb_listener_rule.traffic[each.key].arn
    role      = aws_iam_role.traffic[0].arn
  } : null
  execution_role  = aws_iam_role.execution[each.key].arn
  task_role       = aws_iam_role.task.arn
  architecture    = var.architecture
  subnets         = var.app_subnet_ids
  security_groups = concat([aws_security_group.app["ecs"].id], each.key == "backend" ? [aws_security_group.data_client.id] : [])
  environment = each.key == "backend" ? {
    PORT            = tostring(each.value)
    CORS_ORIGIN     = local.origin
    REDIS_CLUSTER   = tostring(local.cluster_mode)
    RUST_LOG        = "info,sqlx=warn"
    SECRET_REVISION = tostring(var.secret_revision)
  } : { BACKEND_PORT = tostring(local.ports.backend) }
  secrets = each.key == "backend" ? {
    for key in ["DATABASE_URL", "REDIS_URL"] : key => "${aws_secretsmanager_secret.connections.arn}:${key}::"
  } : {}
  depends_on = [
    aws_iam_role_policy_attachment.traffic,
    aws_lb_listener_rule.api, aws_iam_role_policy_attachment.execution,
    aws_iam_role_policy.backend_secrets, aws_secretsmanager_secret_version.connections,
    aws_vpc_endpoint.interface, aws_security_group_rule.tasks_from_alb,
    aws_security_group_rule.alb_to_tasks, aws_security_group_rule.data_from_tasks,
    aws_security_group_rule.tasks_to_data, aws_security_group_rule.tasks_to_s3,
    aws_security_group_rule.tasks_to_endpoints, aws_security_group_rule.endpoints_from_tasks
  ]
}
