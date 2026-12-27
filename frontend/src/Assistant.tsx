import { useState } from 'react'
import { Sparkles, CalendarPlus, Check } from 'lucide-react'
import { request, tasks, type Todo } from './api'
import { english, t, locale } from './locale'
import type { Ready } from './studio'
import { dateKey } from './studio'

function localInput(d: Date) {
  return (
    dateKey(d) +
    'T' +
    [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
  )
}

export function parseGoal(raw: string, now = new Date()) {
  const when = new Date(now)
  when.setSeconds(0, 0)
  let found = false,
    scheduled = false
  let title = raw
    .trim()
    .replace(
      /(?<![\p{L}\p{N}_])(?:ngày\s+)?(ngày mai|(?<!hoa\s)mai|tomorrow|hôm nay|today|thứ\s*(hai|ba|tư|năm|sáu|bảy|[2-7])|chủ nhật|monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?=\s|,|$)/iu,
      (_, day: string, vn: string) => {
        const key = day.toLowerCase()
        const en = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
        const weekday = vn
          ? Number(vn) - 1 || ['', 'hai', 'ba', 'tư', 'năm', 'sáu', 'bảy'].indexOf(vn.toLowerCase())
          : key === 'chủ nhật'
            ? 0
            : en.indexOf(key)
        const delta =
          weekday >= 0 ? (weekday - now.getDay() + 7) % 7 : /mai|tomorrow/.test(key) ? 1 : 0
        when.setDate(now.getDate() + delta)
        found = true
        return ' '
      },
    )
  title = title.replace(
    /(?<![\p{L}\p{N}_])(?:lúc\s+|at\s+)?(\d{1,2})\s*(?:(?:giờ|h|:)\s*(?:(\d{1,2})(?:\s*phút)?)?\s*(sáng|chiều|tối|am|pm)?|(am|pm))(?=\s|,|$)/iu,
    (full, h, m, part, en) => {
      let hour = Number(h)
      const minute = Number(m || 0)
      if (hour > 23 || minute > 59) return full
      const half = (part || en || '').toLowerCase()
      if (['chiều', 'tối', 'pm'].includes(half) && hour < 12) hour += 12
      if (['sáng', 'am'].includes(half) && hour === 12) hour = 0
      when.setHours(hour, minute)
      scheduled = true
      return ' '
    },
  )
  if (!scheduled) when.setHours(18, 0, 0, 0)
  if (!found && scheduled && when < now) when.setDate(when.getDate() + 1)
  return {
    title: title
      .replace(/\s+/g, ' ')
      .replace(/^[,\s]+|[,\s]+$/g, '')
      .trim(),
    due: found || scheduled ? localInput(when) : '',
  }
}

function stepsFor(title: string) {
  if (/aws/i.test(title))
    return [
      'IAM & VPC',
      'EC2, S3 & RDS',
      'Docker & ECS',
      'Terraform & CI/CD',
      t('Triển khai dự án mẫu', 'Deploy a sample project'),
    ]
  if (/học|ôn tập|learn|study/i.test(title))
    return [
      t('Chọn tài liệu và mục tiêu', 'Choose resources and a goal'),
      t('Học một khái niệm', 'Study one topic'),
      t('Làm bài tập nhỏ', 'Try a small exercise'),
      t('Ghi lại điều cần ôn', 'Write down review notes'),
    ]
  if (/viết|báo cáo|write|report/i.test(title))
    return [
      t('Thu thập dữ liệu', 'Collect material'),
      t('Lập dàn ý', 'Outline'),
      t('Viết bản nháp', 'Draft'),
      t('Đọc lại và hoàn thiện', 'Review and finish'),
    ]
  return [
    t('Xác định kết quả mong muốn', 'Define the desired result'),
    t('Chuẩn bị tài liệu cần thiết', 'Gather what you need'),
    t('Thực hiện bước nhỏ đầu tiên', 'Take the first small step'),
    t('Kiểm tra kết quả', 'Review the outcome'),
  ]
}
export function Assistant({ s }: { s: Ready }) {
  const [goal, edit] = useState('')
  const [preview, showPreview] = useState(false)
  const [title, name] = useState('')
  const [due, schedule] = useState('')
  const [steps, update] = useState('')
  const [energy, choose] = useState('medium')
  const [busy, wait] = useState(false)
  const active = s.todos.filter((x) => !x.completed)
  const rank = { urgent: 4, high: 3, medium: 2, low: 1 }
  const estimate = (x: Todo) =>
    rank[x.priority] + (x.due_at && Date.parse(x.due_at) < Date.now() + 86400000 ? 5 : 0)
  const recommended = [...active]
    .sort((a, b) =>
      energy === 'low'
        ? rank[a.priority] - rank[b.priority]
        : energy === 'high'
          ? estimate(b) - estimate(a)
          : Number(b.status === 'doing') - Number(a.status === 'doing') ||
            estimate(b) - estimate(a),
    )
    .slice(0, 3)
  const load = active.filter(
    (x) => x.due_at && Date.parse(x.due_at) < new Date().setHours(24, 0, 0, 0),
  ).length
  function parse() {
    const result = parseGoal(goal)
    showPreview(true)
    name(result.title || goal)
    schedule(result.due)
    update('')
    s.report('')
  }
  async function remote() {
    wait(true)
    s.report('')
    try {
      const lines = await request<string[]>('/studio/plan', 'POST', { goal: title, english })
      update(lines.join('\n'))
    } catch (e) {
      s.report((e as Error).message)
    } finally {
      wait(false)
    }
  }
  async function save() {
    wait(true)
    s.report('')
    try {
      const checklist = steps
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .map((title) => ({ title, done: false }))
      await tasks('').create({
        title: title.trim(),
        due_at: due ? new Date(due).toISOString() : null,
        checklist,
      })
      edit('')
      showPreview(false)
      name('')
      schedule('')
      update('')
      s.reload()
      s.say(t('Đã thêm vào danh sách cá nhân.', 'Added to your personal tasks.'))
    } catch (e) {
      s.report((e as Error).message)
    } finally {
      wait(false)
    }
  }
  return (
    <div className="studio-grid">
      <section className="studio-card">
        <h2>
          <Sparkles />
          {t('Trợ lý lên lịch', 'Planning assistant')}
        </h2>
        <p>
          {t(
            'Nhập việc kèm thứ, giờ hoặc “ngày mai”. Bạn sẽ xem lại trước khi lưu.',
            'Include a weekday, time or “tomorrow”. Review the plan before adding it.',
          )}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            parse()
          }}
        >
          <label>
            {t('Bạn muốn làm gì?', 'What do you want to do?')}
            <input
              className="field"
              required
              maxLength={255}
              value={goal}
              onChange={(e) => {
                edit(e.target.value)
                showPreview(false)
                name('')
              }}
              placeholder={t('Thứ sáu 8 giờ tối học Docker', 'Study Docker Friday at 8pm')}
            />
          </label>
          <div className="studio-actions">
            <button className="primary" disabled={!goal.trim()}>
              <CalendarPlus />
              {t('Phân tích', 'Preview')}
            </button>
            <small>{t('Chạy trên thiết bị', 'On device')}</small>
          </div>
        </form>
        {preview && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            <label>
              {t('Công việc', 'Task')}
              <input
                required
                maxLength={255}
                className="field"
                value={title}
                onChange={(e) => name(e.target.value)}
              />
            </label>
            <label>
              {t('Thời hạn dự kiến', 'Proposed deadline')}
              <input
                type="datetime-local"
                className="field"
                value={due}
                onChange={(e) => schedule(e.target.value)}
              />
            </label>
            <div className="studio-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => update(stepsFor(title).join('\n'))}
              >
                {t('Chia nhỏ theo mẫu', 'Suggest steps')}
              </button>
              {s.options?.ai && (
                <button
                  type="button"
                  className="secondary"
                  disabled={busy || !title.trim()}
                  onClick={() => void remote()}
                >
                  {t('Gửi tiêu đề cho AI', 'Send title to AI')}
                </button>
              )}
            </div>
            <label>
              {t('Việc con, mỗi dòng một việc', 'Steps, one per line')}
              <textarea
                className="field"
                rows={5}
                value={steps}
                onChange={(e) => update(e.target.value)}
              />
            </label>
            <button className="primary mt-4" disabled={busy || !title.trim()}>
              <Check />
              {t('Thêm vào kế hoạch', 'Add to plan')}
            </button>
          </form>
        )}
        <p>
          {s.options?.ai
            ? t('AI chỉ nhận tiêu đề khi bạn yêu cầu.', 'AI gets only the title on request.')
            : t(
                'AI bên ngoài đang tắt. Bộ quy tắc và mẫu có sẵn vẫn dùng được.',
                'External AI is off. Local rules and templates are available.',
              )}
        </p>
      </section>
      <section className="studio-card">
        <h2>
          {t('Gợi ý từ', 'Suggestions from')} {s.pet.name}
        </h2>
        <p>
          {t(
            'Chọn năng lượng hiện tại để ưu tiên việc nhẹ, việc đang làm hoặc việc quan trọng.',
            'Choose an energy level to prioritise lighter tasks, ongoing work or high priorities.',
          )}
        </p>
        <div className="study-times">
          {[
            ['low', t('Thấp', 'Low')],
            ['medium', t('Vừa', 'Medium')],
            ['high', t('Cao', 'High')],
          ].map(([id, label]) => (
            <button key={id} aria-pressed={energy === id} onClick={() => choose(id)}>
              {label}
            </button>
          ))}
        </div>
        {load >= 4 && (
          <p className="studio-tip">
            {load}{' '}
            {t(
              'việc đến hạn hoặc quá hạn hôm nay. Thử dời một việc chưa gấp.',
              'tasks due today or overdue. Consider rescheduling one.',
            )}
          </p>
        )}
        {recommended.map((v) => (
          <div className="pick-line" key={v.id}>
            <strong>{v.title}</strong>
            <p>
              {v.due_at
                ? new Date(v.due_at).toLocaleString(locale)
                : t('Chưa đặt hạn', 'No deadline')}
            </p>
          </div>
        ))}
        {!recommended.length && (
          <p>{t('Danh sách cá nhân đã xong.', 'All personal tasks are done.')}</p>
        )}
      </section>
    </div>
  )
}
