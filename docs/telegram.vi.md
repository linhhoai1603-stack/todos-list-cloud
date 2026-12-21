# Báo cáo GitHub Actions qua Telegram

Mỗi lần chạy có một báo cáo tổng hợp bằng tiếng Việt. CI trên main, Deploy to ECS, Infrastructure và Release Please gửi khi hoàn tất. PR chỉ gửi khi thất bại. Báo cáo CI bao gồm trạng thái đẩy image lên ECR. Workflow bỏ qua toàn bộ job sẽ không gửi tin. Một lần phát hành GitHub Release khác với bước đẩy image.

## Kết nối

1. Mở [BotFather](https://t.me/BotFather), gửi `/newbot`, đặt tên và username kết thúc bằng `bot`. Mở bot mới và nhấn Start.
2. Trong [Actions Secrets](https://github.com/linhhoai1603-stack/todos-list-cloud/settings/secrets/actions), lưu token thành TELEGRAM_BOT_TOKEN và ID số của cuộc trò chuyện thành TELEGRAM_CHAT_ID. Chỉ dùng bot riêng của dự án. Không đưa token vào trình duyệt, lịch sử lệnh, Git, ảnh chụp hay tin nhắn.
3. Mở [Telegram report](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/workflows/telegram.yml) → Run workflow → main. Kiểm tra tin nhắn thử. Lệnh này không tác động AWS.
4. Muốn tắt, xóa một trong hai secret hoặc tắt workflow Telegram report. Nếu token bị lộ, dùng BotFather để thu hồi và cấp lại.

Workflow [telegram.yml](../.github/workflows/telegram.yml) chạy theo [workflow_run](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_run) từ nhánh mặc định. Không chạy code hay tải artifact từ PR. Chỉ gửi trạng thái, tên job, bước lỗi, SHA, thời lượng và link. Không chuyển log sang Telegram. Nếu gửi lỗi, xem trạng thái riêng của Telegram report. Quyền merge không phụ thuộc Telegram.

Có thể chạy `node --test scripts/telegram.test.mjs` để kiểm tra với API giả lập. Bot thật sử dụng [sendMessage](https://core.telegram.org/bots/api#sendmessage).
