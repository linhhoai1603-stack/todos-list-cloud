output "url" { value = local.origin }
output "cluster" { value = aws_ecs_cluster.app.name }
output "services" { value = { for k, service in module.service : k => service.name } }
output "targets" { value = { for k, tg in aws_lb_target_group.app : k => tg.arn } }
output "endpoint_ids" { value = merge({ s3 = local.s3.id }, { for k, ep in aws_vpc_endpoint.interface : k => ep.id }) }
output "secret_arn" { value = aws_secretsmanager_secret.connections.arn }
