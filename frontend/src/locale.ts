export const english = localStorage.getItem('daylist.lang') === 'en'
export const locale = english ? 'en-US' : 'vi-VN'
export const t = (vi: string, en: string) => (english ? en : vi)
document.documentElement.lang = english ? 'en' : 'vi'
document.title = 'Daylist · ' + t('Việc cần làm', 'Tasks')
export function switchLanguage() {
  localStorage.setItem('daylist.lang', english ? 'vi' : 'en')
  location.reload()
}

// Only translate server-owned labels and validation errors, never user content.
const messages: Record<string, string> = {
  'nhắc đến bạn': 'mentioned you',
  'bình luận': 'commented',
  'giao việc cho bạn': 'assigned you a task',
  'Tạo nhóm': 'Created team',
  'Cập nhật thành viên': 'Updated members',
  'Thêm việc': 'Added task',
  'Sửa việc': 'Edited task',
  'Xóa việc': 'Deleted task',
  'Hoàn thành': 'Completed',
  'Bắt đầu': 'Started',
  'Đưa về cần làm': 'Reopened',
  'Bình luận': 'Commented',
  'Khôi phục': 'Restored',
  'Vui lòng đăng nhập lại.': 'Please sign in again.',
  'Tên đăng nhập, mật khẩu hoặc mã xác thực không đúng.':
    'Incorrect username, password or verification code.',
  'Yêu cầu không hợp lệ.': 'This action is not available.',
  'Tên đăng nhập này đã được sử dụng.': 'Username already taken.',
  'Quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.':
    'Too many attempts. Try again in a few minutes.',
  'Không kết nối được dịch vụ. Vui lòng kiểm tra cấu hình.':
    'Service unavailable. Check its configuration.',
  'Không thể xác thực. Vui lòng thử lại.': 'Could not authenticate. Try again.',
  'Không tìm thấy tài nguyên.': 'Item not found.',
  'Lỗi máy chủ. Vui lòng thử lại.': 'Server error. Try again.',
  'Không tìm thấy người bạn này.': 'No matching user found.',
  'Không tìm thấy tên đăng nhập này.': 'Username not found.',
  'Bạn đã có phiên tập trung.': 'A focus session is already active.',
  'Phiên đã thay đổi. Hãy tải lại.': 'Session changed. Reload and try again.',
  'Mật khẩu cần từ 8 đến 128 ký tự.': 'Use a password with 8 to 128 characters.',
  'Tên đăng nhập cần 3–32 ký tự gồm chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.':
    'Use 3–32 letters without accents, digits, periods, underscores or hyphens.',
  'Liên kết đã hết hạn hoặc đã sử dụng.': 'Link is expired or already used.',
  'Email không hợp lệ.': 'Invalid email address.',
  'Hãy kiểm tra thư vừa gửi hoặc gửi lại sau 1 phút kể từ lần gửi trước.':
    'Check your last email or resend one minute after the previous request.',
  'Hãy mở liên kết trong trình duyệt đang đăng nhập tài khoản yêu cầu xác minh.':
    'Open the link in the browser signed in to the account that requested verification.',
  'Email này đã liên kết tài khoản khác.': 'Email already linked to another account.',
  'Chọn hạn để lặp hoặc nhắc việc.': 'Select a deadline to repeat or set a reminder.',
  'Tiêu đề phải có từ 1 đến 255 ký tự.': 'Title must contain 1–255 characters.',
  'Tên nhóm cần 1–64 ký tự.': 'Team names require 1–64 characters.',
  'Hết thời gian thiết lập. Hãy tạo khóa mới.': 'Setup expired. Generate a new key.',
  'Người nhận không thuộc nhóm.': 'The assignee is not a team member.',
  'Bình luận cần 1–2.000 ký tự.': 'Comments require 1–2,000 characters.',
}
export function serverText(value: string, fallback = value) {
  return english ? (Object.hasOwn(messages, value) ? messages[value] : fallback) : value
}
