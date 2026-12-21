resource "aws_cloudwatch_log_group" "service" {
  name              = "/ecs/${var.name}"
  retention_in_days = 7
}

resource "aws_ecs_task_definition" "service" {
  family                   = var.name
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = var.execution_role
  task_role_arn            = var.task_role
  runtime_platform {
    cpu_architecture        = var.architecture
    operating_system_family = "LINUX"
  }
  container_definitions = jsonencode([{
    name                   = var.container
    essential              = true
    image                  = var.image
    readonlyRootFilesystem = var.container == "backend"
    linuxParameters        = { capabilities = { add = [], drop = ["ALL"] } }
    portMappings           = [{ containerPort = var.port, hostPort = var.port, protocol = "tcp" }]
    mountPoints            = []
    systemControls         = []
    volumesFrom            = []
    environment            = [for name, value in var.environment : { name = name, value = value }]
    secrets                = [for name, arn in var.secrets : { name = name, valueFrom = arn }]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.service.name
        awslogs-region        = var.region
        awslogs-stream-prefix = "ecs"
      }
    }
  }])
  lifecycle { create_before_destroy = true }
}
resource "aws_ecs_service" "service" {
  name                              = var.name
  cluster                           = var.cluster
  task_definition                   = aws_ecs_task_definition.service.arn
  desired_count                     = var.enabled ? var.replicas : 0
  launch_type                       = "FARGATE"
  platform_version                  = "1.4.0"
  health_check_grace_period_seconds = 45
  wait_for_steady_state             = true
  propagate_tags                    = "SERVICE"
  dynamic "deployment_circuit_breaker" {
    for_each = var.traffic == null ? [1] : []
    content {
      enable   = true
      rollback = true
    }
  }
  dynamic "deployment_configuration" {
    for_each = var.traffic == null ? [] : [1]
    content {
      strategy             = "BLUE_GREEN"
      bake_time_in_minutes = 5
    }
  }
  dynamic "alarms" {
    for_each = length(var.alarm_names) > 0 ? [1] : []
    content {
      enable      = true
      rollback    = true
      alarm_names = var.alarm_names
    }
  }
  network_configuration {
    subnets          = var.subnets
    security_groups  = var.security_groups
    assign_public_ip = false
  }
  load_balancer {
    dynamic "advanced_configuration" {
      for_each = var.traffic == null ? [] : [var.traffic]
      content {
        alternate_target_group_arn = advanced_configuration.value.alternate
        production_listener_rule   = advanced_configuration.value.rule
        role_arn                   = advanced_configuration.value.role
      }
    }
    target_group_arn = var.target
    container_name   = var.container
    container_port   = var.port
  }
  timeouts {
    create = "25m"
    update = "25m"
  }
}
output "name" { value = aws_ecs_service.service.name }
