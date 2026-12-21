variable "blue_green" {
  type        = bool
  default     = false
  description = "Enable native ECS blue/green with an additional target group per service."
}

resource "aws_lb_target_group" "green" {
  for_each             = var.blue_green ? local.ports : {}
  name_prefix          = each.key == "frontend" ? "td-fg-" : "td-bg-"
  port                 = each.value
  protocol             = "HTTP"
  target_type          = "ip"
  vpc_id               = var.vpc_id
  deregistration_delay = 30
  health_check {
    path                = each.key == "frontend" ? "/" : "/health"
    matcher             = "200"
    healthy_threshold   = 2
    unhealthy_threshold = 3
    interval            = 20
    timeout             = 5
  }
  lifecycle { create_before_destroy = true }
}

resource "aws_lb_listener_rule" "traffic" {
  for_each     = var.blue_green ? local.ports : {}
  listener_arn = aws_lb_listener.web.arn
  priority     = each.key == "backend" ? 5 : 8
  condition {
    path_pattern { values = each.key == "backend" ? ["/api", "/api/*", "/health", "/live"] : ["/*"] }
  }
  action {
    type = "forward"
    forward {
      target_group {
        arn    = aws_lb_target_group.app[each.key].arn
        weight = 100
      }
      target_group {
        arn    = aws_lb_target_group.green[each.key].arn
        weight = 0
      }
    }
  }
  # ECS owns the active target and listener weights after provisioning.
  lifecycle { ignore_changes = [action] }
}

resource "aws_iam_role" "traffic" {
  count = var.blue_green ? 1 : 0
  name  = "${local.name}-traffic"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "ecs.amazonaws.com" }
      Condition = { StringEquals = { "aws:SourceAccount" = var.account_id } }
    }]
  })
}
resource "aws_iam_role_policy_attachment" "traffic" {
  count      = var.blue_green ? 1 : 0
  role       = aws_iam_role.traffic[0].name
  policy_arn = "arn:aws:iam::aws:policy/AmazonECSInfrastructureRolePolicyForLoadBalancers"
}
