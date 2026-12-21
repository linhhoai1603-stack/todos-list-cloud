resource "aws_security_group" "app" {
  for_each    = toset(["alb", "ecs", "vpce"])
  name_prefix = "${local.name}-${each.key}-"
  description = "Managed access for ${local.name} ${each.key}"
  vpc_id      = data.aws_vpc.project.id
  tags        = { Name = "${local.name}-${each.key}" }
  lifecycle { create_before_destroy = true }
  depends_on = [terraform_data.preflight]
}

resource "aws_security_group_rule" "alb_public" {
  for_each          = local.tls ? toset(["80", "443"]) : toset(["80"])
  description       = "HTTP or HTTPS clients"
  type              = "ingress"
  security_group_id = aws_security_group.app["alb"].id
  protocol          = "tcp"
  from_port         = tonumber(each.key)
  to_port           = tonumber(each.key)
  cidr_blocks       = ["0.0.0.0/0"]
}
resource "aws_security_group_rule" "alb_to_tasks" {
  for_each                 = local.ports
  description              = "ALB to ${each.key}"
  type                     = "egress"
  security_group_id        = aws_security_group.app["alb"].id
  source_security_group_id = aws_security_group.app["ecs"].id
  protocol                 = "tcp"
  from_port                = each.value
  to_port                  = each.value
}
resource "aws_security_group_rule" "tasks_from_alb" {
  for_each                 = local.ports
  description              = "ALB only to ${each.key}"
  type                     = "ingress"
  security_group_id        = aws_security_group.app["ecs"].id
  source_security_group_id = aws_security_group.app["alb"].id
  protocol                 = "tcp"
  from_port                = each.value
  to_port                  = each.value
}
resource "aws_security_group_rule" "tasks_to_endpoints" {
  description              = "HTTPS to private AWS endpoints"
  type                     = "egress"
  security_group_id        = aws_security_group.app["ecs"].id
  source_security_group_id = aws_security_group.app["vpce"].id
  protocol                 = "tcp"
  from_port                = 443
  to_port                  = 443
}
resource "aws_security_group_rule" "endpoints_from_tasks" {
  description              = "HTTPS from Fargate only"
  type                     = "ingress"
  security_group_id        = aws_security_group.app["vpce"].id
  source_security_group_id = aws_security_group.app["ecs"].id
  protocol                 = "tcp"
  from_port                = 443
  to_port                  = 443
}
resource "aws_security_group_rule" "tasks_to_s3" {
  description       = "ECR image layers through S3"
  type              = "egress"
  security_group_id = aws_security_group.app["ecs"].id
  prefix_list_ids   = [local.s3.prefix_list_id]
  protocol          = "tcp"
  from_port         = 443
  to_port           = 443
}
# Only attach this extra egress-only group to backend tasks.
resource "aws_security_group" "data_client" {
  name_prefix = "${local.name}-db-client-"
  description = "Backend only access to the data services"
  vpc_id      = var.vpc_id
}
resource "aws_security_group_rule" "tasks_to_data" {
  for_each                 = local.data_ports
  description              = "Backend to ${each.key}"
  type                     = "egress"
  security_group_id        = aws_security_group.data_client.id
  source_security_group_id = data.aws_security_group.data[each.key].id
  protocol                 = "tcp"
  from_port                = each.value
  to_port                  = each.value
}
resource "aws_security_group_rule" "data_from_tasks" {
  for_each                 = local.data_ports
  description              = "Allow ${local.name} ECS to ${each.key}"
  type                     = "ingress"
  security_group_id        = data.aws_security_group.data[each.key].id
  source_security_group_id = aws_security_group.app["ecs"].id
  protocol                 = "tcp"
  from_port                = each.value
  to_port                  = each.value
}
