# GitHub Actions cho todos-list-cloud

CI kiểm tra Terraform, build Docker Compose, chạy test Rust, TypeScript, CRUD, health và cache Redis. Runner tạo .env tạm bằng scripts/init-env.mjs. PR chỉ chạy kiểm thử. Khi push lên main và cả hai job thành công, CI tự build ARM64 và push hai image ECR với tag Git SHA đầy đủ. Chỉ job publish dùng OIDC. Chạy CI thủ công chỉ kiểm thử.

Đặt enable_github_ci = true trong terraform.tfvars và giữ giá trị này khi bật CD. Biến GitHub Actions ECR_ROLE_ARN chứa ARN role publisher chỉ có quyền ECR. Nếu chỉ cần khởi tạo phần này lần đầu, dùng Terraform plan với -target=module.ecr và -target=aws_iam_role_policy.publish, kiểm tra rồi apply plan đã lưu. Giữ state để quản lý và dọn tài nguyên sau này. Mỗi repo giữ 5 image mới nhất và có thể phát sinh phí lưu trữ.

## Chuẩn bị CD một lần

1. Bảo vệ nhánh main và yêu cầu review thay đổi workflow. Kiểm tra Settings → Actions cho phép chạy GitHub Actions. Workflow dùng runner ARM64 cho repo công khai.
2. Khi muốn chạy lại AWS, làm theo [Terraform](terraform/README.md). Cần VPC, PostgreSQL và Redis phù hợp. Đặt `enable_github_cd = true` trong terraform.tfvars. Nếu tài khoản đã có OIDC provider token.actions.githubusercontent.com, đặt thêm `github_oidc_provider_arn` bằng ARN đó. Lần đầu để run_backend và run_frontend bằng false. Xem kỹ plan trước khi apply vì stack tạo tài nguyên tính phí.
3. Lấy output `github_role_arn` rồi thêm vào Settings → Secrets and variables → Actions → Variables → New repository variable với tên `AWS_ROLE_ARN`. Role chỉ tin cậy main của repo này theo [định dạng OIDC có ID](https://docs.github.com/en/actions/reference/security/oidc). Nếu repo dùng định dạng cũ, đối chiếu claim sub và sửa đúng chuỗi trong terraform/github_oidc.tf. Không dùng wildcard.
4. Giữ DATABASE_URL và REDIS_URL trong AWS Secrets Manager theo hướng dẫn Terraform. ECS nạp chúng lúc khởi động. Không đưa .env, mật khẩu hay AWS access key vào repo hoặc image. Frontend build với VITE_API_URL=/api.

## Phát hành

Trong Actions → Deploy to ECS → Run workflow, chọn main. CI phải thành công trước khi phát hành.

- Lần đầu giữ chọn publish_only. Workflow đẩy hai image ARM64 lên ECR us-east-1 với tag là Git SHA đầy đủ. Dùng SHA trong Summary cho image_tag, bỏ frontend_tag riêng hoặc đặt cùng SHA, bật run_backend và run_frontend rồi plan và apply để khởi chạy ECS.
- Khi cả hai service đã chạy, bỏ chọn publish_only để cập nhật todoapp-dev-backend rồi todoapp-dev-frontend bằng digest. Workflow dùng lại image nếu tag đã tồn tại và kiểm tra từng service đã ổn định đúng revision. Nếu frontend lỗi sau khi backend thành công, kiểm tra cả hai revision và khôi phục revision cũ trong ECS nếu cần.
- Đồng bộ tag trong tfvars trước lần apply tiếp theo để tránh quay về image cũ. Nếu đổi region, tên cluster hay repository, cập nhật cả cd.yml và scripts/release.sh.
