# Vận hành Daylist

Xem [báo cáo Telegram](telegram.vi.md) để cấu hình bot, gửi thử và kiểm tra lỗi gửi tin.

## Những gì hoạt động ngay

- PR vào main chạy Gitleaks, kiểm tra theo đường dẫn và một job tổng hợp Required CI. Nhánh chính bắt buộc cập nhật theo main và qua job này. Không cần một reviewer thứ hai.
- Thay đổi frontend kích hoạt ESLint và npm audit. Backend kích hoạt fmt và Clippy. Khi ứng dụng thay đổi, hai image local dùng BuildKit cache để kiểm tra tích hợp. Trivy chặn lỗi CRITICAL có bản vá. Gitleaks quét cây file hiện tại, không quét toàn bộ lịch sử.
- Thay đổi Terraform chạy fmt, validate, TFLint và tập quy tắc Checkov được liệt kê trong checks.yml. Không cấp AWS credentials cho PR. PR chỉ sửa Markdown không chạy Docker hoặc publish.
- Chạy `node scripts/demo-release.mjs deploy` để xem luồng, hoặc `bash scripts/test-release.sh` trên Linux có jq để kiểm tra release.sh bằng AWS CLI giả lập.

## Version và phát hành

Release Please dùng một version chung khởi điểm 1.0.0. Dùng `fix:` cho patch, `feat:` cho minor, `feat!:` cho major. Cài GitHub App riêng cho repo với Contents và Pull requests read/write, Issues read/write cho nhãn. Đặt RELEASE_APP_ID trong Variables và RELEASE_APP_PRIVATE_KEY trong Secrets. Không lưu private key trong repo. Khi có App, workflow version.yml sẽ tạo PR cập nhật version.txt, manifest và CHANGELOG. Merge PR phát hành để tạo tag và GitHub Release. Không tự duyệt PR bằng token của workflow.

Git SHA xác định bản triển khai. Với cùng một cây nguồn, publisher gắn tag SHA mới vào manifest có tag src-<tree>. Nếu thiếu image, runner build ARM64 và quét trước khi đẩy. Cần thay đổi file trong thư mục dịch vụ khi cập nhật tham số build hoặc cần làm mới base image. Nếu main chỉ thay đổi tài liệu, dùng target publish để tạo cặp tag trước khi deploy. Các image bị lifecycle dọn sau năm bản gần nhất có thể không còn để rollback.

## Kích hoạt AWS khi có ngân sách

Các bước này chưa được chạy. Dùng ba VPC hoặc ba bộ hạ tầng độc lập trong cùng một tài khoản us-east-1. Sử dụng tên project ToDoApp và environment dev, staging, production. Mỗi môi trường cần database, cache, mạng và state riêng.

1. Khởi tạo thư mục terraform/state riêng một lần nếu chưa có bucket. Bucket có versioning, mã hóa, chặn public, chính sách TLS và prevent_destroy. Lưu state bootstrap ở nơi an toàn. Bật backend S3 trong terraform/backend.tf cho các lần chạy local và dùng key todo/<environment>/terraform.tfstate tương ứng. Mỗi môi trường dùng thư mục làm việc Terraform riêng. Dùng use_lockfile=true và cấp quyền object .tflock. Không dùng chung state dev cho production.
2. Dựng dev trước, bật enable_github_ci và enable_github_cd. Dev quản lý ECR chung. Hai môi trường sau chỉ bật enable_github_cd và dùng github_oidc_provider_arn đã tạo. Để run_frontend và run_backend tắt trong lần đầu. Xem plan và apply thủ công từ máy được ủy quyền. RDS_PASSWORD lưu local, AWS Secrets Manager cấp URL cho task khi khởi động.
3. Repository variable ECR_ROLE_ARN trỏ tới publisher. Đặt AWS_ROLE_ARN riêng trong từng GitHub Environment theo output github_role_arn. Trust của publisher giới hạn main, trust của deploy giới hạn subject theo environment. Chỉ cho phép nhánh được bảo vệ. Khi thay đổi tên repo hay kiểu subject cần sửa trust tương ứng.
4. Chạy Deploy to ECS với target publish. Đặt image_tag theo full SHA, bật hai run flags và apply cho từng môi trường. Khi đã có service chạy, đặt DEPLOY_ENABLED=true. Chọn target production để đi qua dev, staging, rồi chờ chủ repo duyệt ở production. Cùng SHA cho cả ba môi trường. Kiểm tra digest và health trước khi duyệt. Không chạy Terraform với tag cũ sau một lần deploy.
5. Tùy chọn TF_PLAN_ENABLED=true để chạy Infrastructure thủ công trên main và kiểm tra drift dev mỗi tuần. Đặt TF_STATE_BUCKET và TF_PLAN_ROLE_ARN theo environment, dùng quyền đọc tài nguyên và state, ghi khóa. TFVARS_JSON và RDS_PASSWORD là environment secrets. Plan không được xuất ra artifact. Chỉ có tổng hợp thay đổi trong Summary. Bật INFRACOST_ENABLED và INFRACOST_API_KEY nếu muốn gửi dữ liệu ước lượng chi phí cho Infracost. Không bật tự động apply.

## Quan sát và rollback

Đặt APP_URL riêng cho từng GitHub Environment, ví dụ `https://dev.example.com` không có dấu gạch chéo cuối. Sau mỗi đợt deploy, runner kiểm tra trang chủ và /health trước khi tiếp tục. Lỗi kiểm thử sau rollout sẽ chặn môi trường tiếp theo. Nó không tự hoàn tác môi trường đã hoàn tất. Để quay về bản cũ, cập nhật dịch vụ về task definition đã biết tốt, kiểm tra digest còn trong ECR, rồi đồng bộ lại tfvars.

- Mặc định ECS rolling dùng circuit breaker. Chọn monitoring=true để thêm dashboard, cảnh báo và rollback ECS. Chọn blue_green=true để dùng hai target group mỗi service, ECS tự đổi trọng số, theo dõi 5 phút và luôn bật alarm. Hãy thử ở dev trước. Đây là cấu hình chưa kiểm chứng trên AWS. Xem [ALB cho ECS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/alb-resources-for-blue-green.html) và [role quản lý traffic](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/AmazonECSInfrastructureRolePolicyForLoadBalancers.html).
- Ngưỡng thử nghiệm chung cho ALB là ít nhất 5 lỗi target 5xx mỗi phút hoặc p95 từ 2 giây trong hai phút liên tiếp. Thiếu dữ liệu không phát cảnh báo. Dashboard và alarm có thể tính phí. Cần có traffic để đánh giá. Nên theo dõi tỉ lệ thành công theo số request và p95 theo cửa sổ 30 ngày, đặt mục tiêu thử nghiệm 99,9% và ngân sách lỗi 0,1% số request. Đây là mục tiêu, không phải kết quả đo.
- Slack tùy chọn dùng repository secret SLACK_WEBHOOK_URL và variable SLACK_ENABLED=true. Chỉ gửi trạng thái CD và liên kết run. Import monitoring/grafana.json vào Grafana khi đã có CloudWatch datasource UID daylist-cloudwatch, nhập output alb_dimension vào biến alb. Không có máy chủ Grafana nào được tạo.
- Các job không dùng Terraform apply tự động. Việc tạo môi trường, đổi loại triển khai và xóa stack cần kiểm tra plan trước. Bản demo không hỗ trợ người dùng riêng biệt. Bật HTTPS và xác thực trước khi dùng dữ liệu thật.
