mock_provider "aws" {}
variables {
  region          = "us-east-1"
  name            = "daylist-test"
  cluster         = "arn:aws:ecs:us-east-1:123456789012:cluster/daylist-test"
  container       = "backend"
  port            = 3000
  target          = "arn:aws:elasticloadbalancing:us-east-1:123456789012:targetgroup/blue/1234567890123456"
  image           = "example/backend:test"
  enabled         = true
  execution_role  = "arn:aws:iam::123456789012:role/execution"
  task_role       = "arn:aws:iam::123456789012:role/task"
  architecture    = "ARM64"
  subnets         = ["subnet-12345678", "subnet-87654321"]
  security_groups = ["sg-12345678"]
  environment     = {}
  secrets         = {}
}
run "private_rolling" {
  command = plan
  assert {
    condition     = !aws_ecs_service.service.network_configuration[0].assign_public_ip && aws_ecs_service.service.deployment_circuit_breaker[0].rollback && aws_ecs_service.service.desired_count == 1
    error_message = "Rolling deployment must stay private and roll back on failure."
  }
}
run "protected_blue_green" {
  command = plan
  variables {
    replicas    = 2
    alarm_names = ["errors", "latency"]
    traffic = {
      alternate = "arn:aws:elasticloadbalancing:us-east-1:123456789012:targetgroup/green/1234567890123456"
      rule      = "arn:aws:elasticloadbalancing:us-east-1:123456789012:listener-rule/app/daylist/1234567890123456/1234567890123456/1234567890123456"
      role      = "arn:aws:iam::123456789012:role/traffic"
    }
  }
  assert {
    condition     = aws_ecs_service.service.deployment_configuration[0].strategy == "BLUE_GREEN" && aws_ecs_service.service.alarms[0].rollback && aws_ecs_service.service.desired_count == 2 && length(aws_ecs_service.service.deployment_circuit_breaker) == 0
    error_message = "Blue/green needs two tasks and alarm rollback."
  }
}
