// Offline walkthrough. No AWS SDK, credentials, network or file access.
const mode = process.argv[2] ?? 'deploy'
const modes = ['pr', 'offline', 'publish', 'deploy', 'test-fail', 'rollback']
if (!modes.includes(mode)) {
  console.error('Chọn ' + modes.join(' | '))
  process.exit(2)
}

const tag = '5496037' // abbreviated for display only
const log = (step, message) => console.log('[' + step + '] ' + message)
log('MÔ PHỎNG', 'Không kết nối GitHub hoặc AWS. Tag viết tắt ' + tag)
log('checks.yml', 'Terraform fmt/validate + Docker Compose + Rust, TypeScript, CRUD, cache')
if (mode === 'test-fail') {
  log('FAIL', 'Smoke test lỗi. Không cấp quyền AWS, không publish, không deploy.')
  process.exit(1)
}
if (mode === 'pr' || mode === 'offline') {
  log('SKIP', mode === 'pr' ? 'Pull request chỉ kiểm thử.' : 'Thiếu ECR_ROLE_ARN. CI kết thúc sau kiểm thử.')
  process.exit(0)
}
log('ci.yml', 'Push main, cả hai kiểm tra đã qua. Gọi release.yml với publish_only=true.')
log('OIDC', 'GitHub cấp JWT. AWS STS xác minh repo và nhánh, cấp phiên tạm cho role publisher.')
for (const repo of ['todo-backend-rust', 'todo-frontend-react']) {
  log('ECR', 'Build ARM64 và push ' + repo + ':' + tag + ' nếu tag chưa tồn tại.')
}
if (mode === 'publish') process.exit(0)
log('cd.yml', 'Người vận hành chọn main và bỏ chọn publish_only. Chạy lại checks.yml.')
log('OIDC', 'Phiên mới cho role deploy. Tra digest đã publish, không build lại.')
for (const app of ['backend', 'frontend']) {
  log('ECS', app + ' tạo task definition mới theo digest, khởi động task private.')
  if (app === 'backend') log('Secrets Manager', 'Execution role nạp DATABASE_URL và REDIS_URL khi task khởi động.')
  if (mode === 'rollback') {
    log('FAIL', 'Backend quay về revision cũ. Dừng trước khi cập nhật frontend.')
    process.exit(1)
  }
  log('ALB', app === 'backend' ? '/health trả 200' : '/ trả 200')
  log('ECS', 'Đúng revision, COMPLETED, running=desired=1, pending=0.')
}
log('PASS', 'Hoàn tất mô phỏng. Không tạo tài nguyên.')
