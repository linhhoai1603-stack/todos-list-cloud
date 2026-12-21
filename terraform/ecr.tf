module "ecr" {
  source = "./modules/ecr"
  names  = var.repositories
}

variable "repositories" {
  type    = object({ backend = string, frontend = string })
  default = { backend = "todo-backend-rust", frontend = "todo-frontend-react" }
}

output "repositories" { value = module.ecr.urls }
