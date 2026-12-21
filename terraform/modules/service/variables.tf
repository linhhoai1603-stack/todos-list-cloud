variable "region" { type = string }
variable "name" { type = string }
variable "cluster" { type = string }
variable "container" { type = string }
variable "port" { type = number }
variable "target" { type = string }
variable "image" { type = string }
variable "enabled" { type = bool }
variable "execution_role" { type = string }
variable "task_role" { type = string }
variable "architecture" { type = string }
variable "subnets" { type = set(string) }
variable "security_groups" { type = list(string) }
variable "environment" { type = map(string) }
variable "secrets" { type = map(string) }
variable "traffic" {
  type = object({
    alternate = string
    rule      = string
    role      = string
  })
  default = null
}
variable "alarm_names" {
  type    = list(string)
  default = []
}
variable "replicas" {
  type    = number
  default = 1
}
