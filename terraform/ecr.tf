module "ecr" {
  source = "./modules/ecr"
  names  = var.environment == "dev" ? var.repositories : {}
}

locals {
  registry_urls = var.environment == "dev" ? module.ecr.urls : {
    for key, name in var.repositories : key => "${var.account_id}.dkr.ecr.${var.region}.amazonaws.com/${name}"
  }
}

variable "repositories" {
  type    = object({ backend = string, frontend = string })
  default = { backend = "todo-backend-rust", frontend = "todo-frontend-react" }
}

output "repositories" { value = local.registry_urls }
