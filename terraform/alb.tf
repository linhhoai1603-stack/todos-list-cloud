resource "aws_lb" "app" {
  name                       = local.name
  load_balancer_type         = "application"
  internal                   = false
  drop_invalid_header_fields = true
  security_groups            = [aws_security_group.app["alb"].id]
  subnets                    = var.public_subnet_ids
  enable_deletion_protection = var.environment == "prod"
}
resource "aws_lb_target_group" "app" {
  for_each             = local.ports
  name_prefix          = each.key == "frontend" ? "td-fe-" : "td-be-"
  port                 = each.value
  protocol             = "HTTP"
  target_type          = "ip"
  vpc_id               = var.vpc_id
  deregistration_delay = 30
  health_check {
    enabled             = true
    path                = each.key == "frontend" ? "/" : "/health"
    matcher             = "200"
    healthy_threshold   = 2
    unhealthy_threshold = 3
    interval            = 20
    timeout             = 5
  }
  lifecycle { create_before_destroy = true }
}
resource "aws_lb_listener" "web" {
  load_balancer_arn = aws_lb.app.arn
  port              = local.tls ? 443 : 80
  protocol          = local.tls ? "HTTPS" : "HTTP"
  certificate_arn   = var.certificate_arn
  ssl_policy        = local.tls ? "ELBSecurityPolicy-TLS13-1-2-2021-06" : null
  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.app["frontend"].arn
  }
}
resource "aws_lb_listener" "redirect" {
  count             = local.tls ? 1 : 0
  load_balancer_arn = aws_lb.app.arn
  port              = 80
  protocol          = "HTTP"
  default_action {
    type = "redirect"
    redirect {
      port        = "443"
      protocol    = "HTTPS"
      status_code = "HTTP_301"
    }
  }
}
resource "aws_lb_listener_rule" "api" {
  listener_arn = aws_lb_listener.web.arn
  priority     = 10
  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.app["backend"].arn
  }
  condition {
    path_pattern { values = ["/api", "/api/*", "/health", "/live"] }
  }
}
locals {
  origin = local.tls ? "https://${var.https_hostname}" : "http://${aws_lb.app.dns_name}"
}
