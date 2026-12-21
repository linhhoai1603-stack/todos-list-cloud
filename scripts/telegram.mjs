import { readFileSync, appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const labels = new Map([
  ['success', '✅ Thành công'], ['failure', '❌ Thất bại'],
  ['skipped', '⏭ Bỏ qua'], ['cancelled', '⛔ Đã hủy'],
  ['timed_out', '⏱ Quá hạn'], ['action_required', '⚠️ Cần xử lý'],
])
const label = value => labels.get(value) ?? '⚪ Chưa xác định'
const failures = ['failure', 'timed_out', 'action_required']
const clean = value => String(value).replace(/[\p{Cc}\p{Cf}]/gu, ' ').slice(0, 80)
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

export function formatReport(repo, run, jobs) {
  const pr = run.event === 'pull_request'
  const ref = pr ? 'PR ' + (run.pull_requests?.[0]?.number ? '#' + run.pull_requests[0].number : 'lỗi') : 'main'
  const seconds = Math.max(0, Math.round((Date.parse(run.updated_at) - Date.parse(run.run_started_at)) / 1000))
  const url = 'https://github.com/' + repo + '/actions/runs/' + run.id + '/attempts/' + run.run_attempt
  const lines = [
    '<b>' + clean(run.name) + ' · ' + label(run.conclusion) + '</b>',
    clean(repo) + ' · ' + ref + ' · <code>' + clean(run.head_sha.slice(0, 7)) + '</code>',
    'Lần chạy #' + run.run_number + ' · ' + Math.floor(seconds / 60) + ' phút ' + seconds % 60 + ' giây',
    '',
  ]
  for (const job of jobs) {
    lines.push(label(job.conclusion) + ' · ' + clean(job.name))
    const failed = job.steps?.find(step => failures.includes(step.conclusion))
    if (failed) lines.push('↳ ' + clean(failed.name))
  }
  lines.push('', '<a href="' + url + '">Mở GitHub Actions</a>')
  return lines.join('\n')
}

export async function send(token, chatId, text, request = fetch) {
  if (!/^\d+:[a-zA-Z0-9_-]+$/.test(token) || !/^-?\d+$/.test(chatId)) {
    throw new Error('Kiểm tra định dạng hai Telegram Secrets.')
  }
  const response = await request('https://api.telegram.org/bot' + token + '/sendMessage', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }),
  }).catch(() => null)
  const payload = await response?.json().catch(() => null)
  if (!response?.ok || !payload?.ok) {
    throw new Error('Telegram không nhận tin. HTTP ' + (response?.status ?? 'timeout') + '. Kiểm tra token, chat ID và /start.')
  }
}

export async function main(env) {
  const note = message => appendFileSync(env.GITHUB_STEP_SUMMARY, message + '\n')
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat, GITHUB_REPOSITORY: repo } = env
  if (!token || !chat) {
    if (env.GITHUB_EVENT_NAME === 'workflow_dispatch') throw new Error('Thiếu TELEGRAM_BOT_TOKEN hoặc TELEGRAM_CHAT_ID.')
    return note('Bỏ qua Telegram vì chưa cấu hình đủ secrets.')
  }
  let text = '✅ <b>Daylist · Kết nối Telegram thành công</b>\n' + clean(repo) + '\nĐây là tin nhắn thử từ GitHub Actions.'
  if (env.GITHUB_EVENT_NAME === 'workflow_run') {
    const { workflow_run: run } = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'))
    const url = 'https://api.github.com/repos/' + repo + '/actions/runs/' + run.id + '/attempts/' + run.run_attempt + '/jobs?per_page=100'
    const response = await fetch(url, {
      headers: { Authorization: 'Bearer ' + env.GH_TOKEN },
      signal: AbortSignal.timeout(15000),
    }).catch(() => null)
    const jobs = response?.ok ? (await response.json()).jobs : []
    if (jobs.length && jobs.every(job => job.conclusion === 'skipped') && run.conclusion === 'success') {
      return note('Không gửi vì toàn bộ job đều bỏ qua.')
    }
    text = formatReport(repo, run, jobs)
    if (!jobs.length) text += '\nKhông tải được chi tiết job.'
  }
  await send(token, chat, text)
  note('Telegram đã xác nhận nhận báo cáo.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.env).catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
