# GitHub Actions cho todos-list-cloud

## Chạy thử không cần AWS

Chạy từng dòng ở thư mục gốc với Node.js 22. Script chỉ in các bước giả lập, không đọc .env, gọi mạng hay tạo tài nguyên. Hai tình huống cuối chủ động trả mã lỗi 1 để minh họa pipeline dừng.

```sh
node scripts/demo-release.mjs offline
node scripts/demo-release.mjs pr
node scripts/demo-release.mjs publish
node scripts/demo-release.mjs deploy
node scripts/demo-release.mjs test-fail
node scripts/demo-release.mjs rollback
```

| Tình huống | Điều quan sát được |
| --- | --- |
| offline | Đã gỡ hai biến role khỏi GitHub. Bản workflow trong tài liệu này bỏ qua phát hành khi thiếu role. |
| pr | Kiểm thử pull request không cần đăng nhập AWS. |
| publish | Khi có hạ tầng và role, push main tạo hai image có cùng tag Git SHA. ECS vẫn phục vụ phiên bản cũ. |
| deploy | Sau khi publish thành công, người vận hành chọn deploy. ECS lấy image theo digest và cập nhật từng service. |
| test-fail | Kiểm thử lỗi nên không đẩy image. |
| rollback | ECS trở lại revision cũ. Job báo lỗi ngay cả khi bản cũ vẫn phục vụ bình thường. |

## Theo dấu một bản phát hành thật

Xem [CI của 5496037](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/runs/50752145360) và [CD cùng commit](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/runs/50752581423). Đây là lịch sử chạy, không phải môi trường đang online.

```mermaid
sequenceDiagram
    participant Dev as Developer
    participant GH as GitHub Actions
    participant STS as AWS STS
    participant ECR
    participant ECS
    participant SM as Secrets Manager
    Dev->>GH: Merge vào main
    GH->>GH: checks.yml kiểm thử
    GH->>STS: OIDC token cho publisher
    STS-->>GH: Phiên AWS tạm thời
    GH->>ECR: Push backend và frontend theo Git SHA
    Dev->>GH: Run workflow trên main, publish_only=false
    GH->>GH: Chạy lại checks.yml
    GH->>STS: OIDC token cho deploy
    STS-->>GH: Phiên AWS tạm thời mới
    GH->>ECR: Tra tag để lấy digest
    GH->>ECS: Đăng ký revision backend theo digest
    ECS->>SM: Execution role lấy hai URL khi khởi động
    ECS-->>GH: Backend hoàn tất đúng revision
    GH->>ECS: Cập nhật frontend và chờ ổn định
```

**CI** kiểm tra mã. **Publish** lưu image đã build lên ECR. **Deploy** đổi image ECS đang chạy. File [release.yml](.github/workflows/release.yml) được CI hoặc CD gọi lại qua workflow_call. Một lần publish không tự tạo GitHub Release hay tag SemVer. Tag là SHA commit đầy đủ, còn digest xác định nội dung image. [Script phát hành](scripts/release.sh) dùng digest để ECS chạy đúng image và sẽ dừng nếu thiếu tag.

## Khóa và mật khẩu được lưu ở đâu?

| Thành phần | Vị trí và cách sử dụng |
| --- | --- |
| Git trên máy | Git Credential Manager quản lý phiên GitHub. Không đặt token trong remote, README hoặc mã nguồn. |
| AWS CLI trên máy | Terraform dùng phiên AWS của người vận hành. Kiểm tra tài khoản bằng `aws sts get-caller-identity`. Không sao chép thông tin đăng nhập này lên runner. |
| Cấu hình local | `.env` nằm ngoài Git. [tf.mjs](terraform/tf.mjs) đọc RDS_PASSWORD để truyền cho tiến trình Terraform qua TF_VAR_database_password. Terraform dùng biến ephemeral và trường ghi một chiều secret_string_wo. |
| GitHub Variables | Settings → Secrets and variables → Actions → Variables. ECR_ROLE_ARN và AWS_ROLE_ARN là định danh role. Không lưu AWS access key hay mật khẩu RDS tại đây. |
| Phiên của runner | Job được quyền id-token: write lấy JWT ngắn hạn. AWS kiểm tra audience, repository và main theo [trust policy](terraform/github_oidc.tf), sau đó STS cấp thông tin đăng nhập tạm. |
| Bí mật backend | Secret todoapp-dev/connections có hai trường DATABASE_URL và REDIS_URL. [Task definition](terraform/ecs.tf) chỉ tham chiếu ARN. ECS nạp giá trị lúc khởi động. Khi đổi secret cần thay task để nhận giá trị mới. |
| Frontend | VITE_API_URL=/api là cấu hình công khai trong JS. Không đưa thông tin đăng nhập vào VITE_* hoặc Dockerfile. |

Muốn kiểm tra pipeline thật mà không dùng AWS, chọn **Actions → CI → Run workflow**. Sự kiện thủ công này chỉ chạy checks. Đừng chọn Deploy to ECS nếu chỉ muốn học. Các bước dưới đây chỉ dành cho lúc chủ động dựng lại hạ tầng có tính phí.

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
