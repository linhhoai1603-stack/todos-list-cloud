variable "vpc_id" { type = string }
variable "public_subnet_ids" { type = set(string) }
variable "app_subnet_ids" { type = set(string) }
variable "data_subnet_ids" { type = set(string) }
variable "existing_s3_endpoint_id" {
  type    = string
  default = null
}
variable "db_identifier" { type = string }
variable "cache_group_id" { type = string }
variable "db_security_group_id" { type = string }
variable "cache_security_group_id" { type = string }
variable "certificate_arn" {
  type    = string
  default = null
}
variable "https_hostname" {
  type    = string
  default = null
}
variable "image_tag" {
  type    = string
  default = "v1.0.0"
}
variable "architecture" {
  type    = string
  default = "ARM64"
  validation {
    condition     = contains(["ARM64", "X86_64"], var.architecture)
    error_message = "Use ARM64 or X86_64."
  }
}
variable "run_frontend" {
  type    = bool
  default = false
}
variable "run_backend" {
  type    = bool
  default = false
}
variable "database_name" {
  type    = string
  default = "postgres"
}
variable "database_user" {
  type    = string
  default = null
}
variable "database_password" {
  type      = string
  ephemeral = true
  sensitive = true
  default   = null
}
variable "secret_revision" {
  type    = number
  default = 1
}
locals {
  name       = "${lower(var.project)}-${var.environment}"
  ports      = { frontend = 8080, backend = 3000 }
  data_ports = { db = 5432, cache = 6379 }
  tls        = var.certificate_arn != null
  app_routes = toset([for rt in data.aws_route_table.app : rt.id])
}
