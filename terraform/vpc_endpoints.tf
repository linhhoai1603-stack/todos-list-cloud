resource "aws_vpc_endpoint" "interface" {
  for_each            = toset(["ecr.api", "ecr.dkr", "logs", "secretsmanager"])
  vpc_id              = var.vpc_id
  service_name        = "com.amazonaws.${var.region}.${each.value}"
  vpc_endpoint_type   = "Interface"
  private_dns_enabled = true
  subnet_ids          = var.app_subnet_ids
  security_group_ids  = [aws_security_group.app["vpce"].id]
  tags                = { Name = "${local.name}-${each.value}" }
}

data "aws_vpc_endpoint" "s3" {
  count        = var.existing_s3_endpoint_id == null ? 0 : 1
  id           = var.existing_s3_endpoint_id
  vpc_id       = var.vpc_id
  service_name = "com.amazonaws.${var.region}.s3"
  lifecycle {
    postcondition {
      condition     = self.vpc_endpoint_type == "Gateway" && self.state == "available" && length(setsubtract(local.app_routes, self.route_table_ids)) == 0
      error_message = "Both app route tables must use the supplied S3 gateway endpoint."
    }
  }
}
resource "aws_vpc_endpoint" "s3" {
  count             = var.existing_s3_endpoint_id == null ? 1 : 0
  vpc_id            = var.vpc_id
  service_name      = "com.amazonaws.${var.region}.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = local.app_routes
  tags              = { Name = "${local.name}-s3" }
  depends_on        = [terraform_data.preflight]
}
locals {
  s3 = {
    id             = var.existing_s3_endpoint_id == null ? aws_vpc_endpoint.s3[0].id : data.aws_vpc_endpoint.s3[0].id
    prefix_list_id = var.existing_s3_endpoint_id == null ? aws_vpc_endpoint.s3[0].prefix_list_id : data.aws_vpc_endpoint.s3[0].prefix_list_id
  }
}
