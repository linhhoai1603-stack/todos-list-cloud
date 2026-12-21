# ToDoApp trên AWS

Cần chuẩn bị tầng dữ liệu trước khi chạy Terraform. Hai cờ chạy task bằng false vẫn cho phép tạo ALB và các endpoint tính phí khi apply toàn bộ.

Từ thư mục gốc dùng Terraform 1.11+, AWS CLI v2, Docker Buildx, Node.js 22 và PowerShell. Lệnh `node terraform/tf.mjs` chạy Terraform bên trong `terraform/`. Script ưu tiên binary cục bộ tại `.local/tfbin/terraform.exe` trên Windows rồi đến Terraform trong PATH.

## 1. Xác định tài nguyên

- Dùng `aws sts get-caller-identity` kiểm tra account. Sao chép `terraform.tfvars.example` thành `terraform.tfvars` khi chưa có file. Giữ nguyên state của môi trường đang chạy.
- Điền ID VPC, ba cặp subnet khác nhau cùng hai AZ, hai ID security group thực tế, tên DB instance và replication group. Dùng region `us-east-1`. Chọn AZ hỗ trợ ARM64 và các app subnet có liên kết route table tường minh.
- Nếu hai route table đã có S3 Gateway Endpoint, điền ID vào `existing_s3_endpoint_id`. Nếu chưa có, đặt `null`. Bốn interface endpoint dùng private DNS và security group chỉ cho HTTPS từ ECS.
- `database_name` là tên database bên trong PostgreSQL. Ưu tiên role ứng dụng riêng có quyền chạy migration trên schema của nó. Với Valkey/Redis, cấu hình này dùng TLS, database 0 và không dùng AUTH token. Code tự chọn cluster mode theo configuration endpoint.
- Cấu hình ACM và DNS bằng `certificate_arn` cùng `https_hostname`, trỏ DNS đến ALB. Nếu bỏ trống, ALB mở HTTP công khai. Ứng dụng dùng chung danh sách và chưa xác thực người dùng. Chỉ dùng dữ liệu thử trong lab.

## 2. Khởi tạo và push

Môi trường mới bắt đầu với `run_frontend = false`, `run_backend = false`. Áp dụng ECR trước để có đích push mà chưa phải trả phí cho ALB và các interface endpoint.

```powershell
node terraform/tf.mjs init
node terraform/tf.mjs validate
node terraform/tf.mjs plan -target=module.ecr -out=ecr.tfplan
node terraform/tf.mjs apply ecr.tfplan
./terraform/push.ps1 -Service backend -Tag v1.0.0
./terraform/push.ps1 -Service frontend -Tag v1.0.0
```

Tag bất biến. Bỏ qua push nếu tag đã có và đúng digest. Dùng tag mới cho mỗi lần phát hành. `image_tag` là tag mặc định cho hai service, `frontend_tag` dùng để ghi đè riêng frontend. Script push build ARM64. Nếu đổi CPU của Fargate, phải build lại image đúng kiến trúc và giữ chứng chỉ RDS trong image backend.

## 3. Bật dịch vụ

Đặt `run_frontend = true`, `run_backend = true` trong `terraform.tfvars` sau khi push. Đặt mật khẩu RDS hiện có trong biến môi trường `TF_VAR_database_password` hoặc dòng `RDS_PASSWORD='...'` của file `.env` ở gốc dự án. Script chỉ chuyển mật khẩu vào biến ephemeral của Terraform. Không ghi mật khẩu vào tfvars, command line hay Git. Dùng cùng mật khẩu cho cả plan và apply. Tăng `secret_revision` khi thay đổi thông tin kết nối để cập nhật secret write-only và thay task.

```powershell
node terraform/tf.mjs plan -out=release.tfplan
node terraform/tf.mjs apply release.tfplan
node terraform/tf.mjs output
$url = node terraform/tf.mjs output -raw url
curl.exe -i "$url/health"
curl.exe -i "$url/api/todos"
curl.exe -i "$url/api/todos"
```

Kỳ vọng hai dịch vụ đều có target healthy. Header `X-Cache` chuyển từ `MISS` sang `HIT` nếu ban đầu chưa có cache. Nếu chưa có mật khẩu, giữ `run_backend = false` để triển khai hạ tầng và frontend riêng. Khi đó các API chưa phục vụ được và ALB trả 503 cho đường dẫn backend.

## 4. Vận hành và chi phí

- Các task chỉ có IP riêng. Xem log trong `/ecs/<project>-<environment>-backend` và `/ecs/<project>-<environment>-frontend` với tên project viết thường. Nếu lỗi pull image, kiểm tra private DNS, S3 route và quyền execution role.
- Mặc định state cục bộ. Bật khung `backend.tf` rồi cấu hình file `prod.tfbackend` với `bucket` và `region` trước khi chạy `node terraform/tf.mjs init -migrate-state -backend-config=prod.tfbackend`. Bucket cần được bảo vệ, bật versioning và cho phép khóa state.
- Kiểm tra bổ sung bằng `checkov -d terraform` và `infracost breakdown --path terraform` khi đã cài công cụ. Các kiểm tra có thể cảnh báo vì lab dùng HTTP, retention 7 ngày, mã hóa do AWS quản lý và tắt deletion protection ngoài prod.
- Bốn interface endpoint trên hai AZ, ALB, public IPv4, Fargate, Secrets Manager, logs và ECR có thể phát sinh phí. Scale về 0 chỉ dừng chi phí tính toán của task. Không xóa state. Dùng `node terraform/tf.mjs plan -destroy` để xem trước việc thu hồi tài nguyên. ECR không cho xóa repository còn image. Tài nguyên đọc bằng data source không thuộc quyền quản lý của state này.
