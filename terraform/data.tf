data "aws_vpc" "project" { id = var.vpc_id }
data "aws_subnet" "tier" {
  for_each = setunion(var.public_subnet_ids, var.app_subnet_ids, var.data_subnet_ids)
  id       = each.value
}
data "aws_route_table" "app" {
  for_each  = var.app_subnet_ids
  subnet_id = each.value
}
data "aws_db_instance" "pg" {
  db_instance_identifier = var.db_identifier
}
data "aws_elasticache_replication_group" "cache" {
  replication_group_id = var.cache_group_id
}
data "aws_elasticache_cluster" "node" {
  cluster_id = sort(tolist(data.aws_elasticache_replication_group.cache.member_clusters))[0]
}
data "aws_security_group" "data" {
  for_each = { db = var.db_security_group_id, cache = var.cache_security_group_id }
  id       = each.value
  vpc_id   = var.vpc_id
}
locals {
  app_azs      = toset([for id in var.app_subnet_ids : data.aws_subnet.tier[id].availability_zone_id])
  cluster_mode = try(length(data.aws_elasticache_replication_group.cache.configuration_endpoint_address) > 0, false)
  cache_host   = local.cluster_mode ? data.aws_elasticache_replication_group.cache.configuration_endpoint_address : data.aws_elasticache_replication_group.cache.primary_endpoint_address
}
resource "terraform_data" "preflight" {
  lifecycle {
    precondition {
      condition     = data.aws_vpc.project.enable_dns_support && data.aws_vpc.project.enable_dns_hostnames && length(data.aws_subnet.tier) == 6 && alltrue([for s in data.aws_subnet.tier : s.vpc_id == var.vpc_id]) && length(local.app_azs) == 2 && alltrue([for tier in [var.public_subnet_ids, var.app_subnet_ids, var.data_subnet_ids] : toset([for id in tier : data.aws_subnet.tier[id].availability_zone_id]) == local.app_azs])
      error_message = "Check VPC DNS and the six subnet IDs across the same two AZs."
    }
    precondition {
      condition     = var.architecture != "ARM64" || !contains(local.app_azs, "use1-az3")
      error_message = "Fargate ARM64 is unavailable in use1-az3."
    }
    precondition {
      condition     = data.aws_db_instance.pg.engine == "postgres" && tonumber(data.aws_db_instance.pg.port) == 5432 && contains(data.aws_db_instance.pg.vpc_security_groups, var.db_security_group_id) && contains(data.aws_elasticache_cluster.node.security_group_ids, var.cache_security_group_id) && coalesce(data.aws_elasticache_replication_group.cache.port, try(data.aws_elasticache_cluster.node.cache_nodes[0].port, null), 0) == 6379 && !data.aws_elasticache_replication_group.cache.auth_token_enabled
      error_message = "Expected PostgreSQL:5432 and Valkey/Redis:6379 without an AUTH token, using the specified security groups."
    }
    precondition {
      condition     = !local.tls || var.https_hostname != null
      error_message = "Set https_hostname for the DNS name matching the certificate."
    }
    precondition {
      condition     = alltrue([for rt in data.aws_route_table.app : alltrue([for r in rt.routes : !can(regex("^igw-", r.gateway_id))])])
      error_message = "App route tables must not route directly to an internet gateway."
    }
  }
}
