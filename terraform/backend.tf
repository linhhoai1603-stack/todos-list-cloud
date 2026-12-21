# For shared state, enable this block after provisioning a private versioned
# bucket, then run terraform init -migrate-state -backend-config=prod.tfbackend
# terraform {
#   backend "s3" {
#     key          = "todo/dev/terraform.tfstate"
#     encrypt      = true
#     use_lockfile = true
#   }
# }
