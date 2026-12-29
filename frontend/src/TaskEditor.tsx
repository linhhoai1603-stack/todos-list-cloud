import { t as word } from './locale'
import { Markdown } from './Markdown'
import { useState, useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Changes, Person, Todo } from './api'

export const priorities = {
  low: word('Thấp', 'Low'),
  medium: word('Vừa', 'Medium'),
  high: word('Cao', 'High'),
  urgent: word('Khẩn cấp', 'Urgent'),
}
export const stages = {
  todo: word('Cần làm', 'To do'),
  doing: word('Đang làm', 'In progress'),
  done: word('Đã xong', 'Done'),
}
export const repeats = {
  none: word('Không lặp', 'No repeat'),
  daily: word('Hàng ngày', 'Daily'),
  weekly: word('Hàng tuần', 'Weekly'),
  monthly: word('Hàng tháng', 'Monthly'),
}
export function Modal({
  name,
  close,
  children,
}: {
  name: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector<HTMLInputElement>('input[autofocus], input[name=title]')?.focus()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} onCancel={close} aria-label={name}>
      <header className="mb-5 flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold">{name}</h2>
        <button
          type="button"
          className="icon-btn"
          aria-label={word('Đóng', 'Close')}
          onClick={close}
        >
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  )
}

function localDate(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export function TaskEditor({
  item,
  initial,
  people,
  close,
  save,
}: {
  item?: Todo
  initial: string
  people: Person[]
  close: () => void
  save: (data: Changes) => Promise<void>
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [due, setDue] = useState(localDate(item?.due_at))
  const [description, setDescription] = useState(item?.description || '')
  const [preview, setPreview] = useState(false)
  const [steps, setSteps] = useState(item?.checklist || [])
  return (
    <Modal
      name={item ? word('Sửa công việc', 'Edit task') : word('Thêm công việc', 'Add task')}
      close={close}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          const field = (key: string) => String(form.get(key) ?? '').trim()
          setBusy(true)
          try {
            await save({
              title: field('title'),
              description,
              checklist: steps.map((s) => ({ ...s, title: s.title.trim() })),
              priority: field('priority') as Todo['priority'],
              status: field('status') as Todo['status'],
              category: field('category'),
              tags: [
                ...new Set(
                  field('tags')
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                ),
              ],
              assignee: field('assignee') || null,
              due_at: due ? new Date(due).toISOString() : null,
              recurrence: due ? (field('repeat') as Todo['recurrence']) : 'none',
              remind_minutes: due && field('reminder') !== '' ? Number(field('reminder')) : null,
            })
            close()
          } catch (err) {
            setError((err as Error).message)
          } finally {
            setBusy(false)
          }
        }}
      >
        <fieldset className="edit-grid" disabled={busy}>
          <label className="wide">
            {word('Tên công việc', 'Task title')}
            <input
              className="field"
              autoFocus
              required
              maxLength={255}
              name="title"
              defaultValue={item?.title || initial}
            />
          </label>
          <label>
            {word('Trạng thái', 'Status')}
            <select className="field" name="status" defaultValue={item?.status}>
              {Object.entries(stages).map(([key, value]) => (
                <option key={key} value={key}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label>
            {word('Ưu tiên', 'Priority')}
            <select className="field" name="priority" defaultValue={item?.priority || 'medium'}>
              {Object.entries(priorities).map(([key, value]) => (
                <option key={key} value={key}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="wide">
            {word('Hạn hoàn thành', 'Due date')}
            <input
              className="field"
              type="datetime-local"
              value={due}
              onChange={(e) => setDue(e.target.value)}
            />
          </label>
          <details
            className="wide repeat-options"
            open={
              !!item?.remind_minutes ||
              item?.remind_minutes === 0 ||
              (!!item && item.recurrence !== 'none')
            }
          >
            <summary>{word('Lặp và nhắc việc', 'Repeat and reminders')}</summary>
            <div className="edit-grid">
              <label>
                {word('Lặp khi hoàn thành', 'Repeat on completion')}
                <select
                  disabled={!due}
                  className="field"
                  name="repeat"
                  defaultValue={item?.recurrence}
                >
                  {Object.entries(repeats).map(([key, value]) => (
                    <option key={key} value={key}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {word('Nhắc qua Telegram / Web Push', 'Telegram / Web Push reminder')}
                <select
                  disabled={!due}
                  className="field"
                  name="reminder"
                  defaultValue={item?.remind_minutes ?? ''}
                >
                  <option value="">{word('Không nhắc', 'No reminder')}</option>
                  <option value="0">{word('Đúng hạn', 'At the deadline')}</option>
                  <option value="15">{word('Trước 15 phút', '15 minutes before')}</option>
                  <option value="60">{word('Trước 1 giờ', '1 hour before')}</option>
                  <option value="1440">{word('Trước 1 ngày', '1 day before')}</option>
                </select>
              </label>
              <small className="wide text-muted">
                {word(
                  'Chọn hạn để bật lặp và nhắc việc. Kết nối Telegram trong Tài khoản hoặc Web Push trong Tiện ích.',
                  'Set a due date for repeats and reminders. Connect Telegram under Account or Web Push under Tools.',
                )}
              </small>
            </div>
          </details>
          {people.length > 0 && (
            <label className="wide">
              {word('Giao cho', 'Assign to')}
              <select className="field" name="assignee" defaultValue={item?.assignee ?? ''}>
                <option value="">{word('Chưa giao', 'Unassigned')}</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.username}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {word('Danh mục', 'Category')}
            <input
              name="category"
              maxLength={48}
              className="field"
              placeholder={word('Học tập', 'Study')}
              defaultValue={item?.category}
            />
          </label>
          <label>
            {word('Thẻ, cách nhau bởi dấu phẩy', 'Tags, separated by commas')}
            <input
              name="tags"
              className="field"
              placeholder="AWS, DevOps"
              defaultValue={item?.tags.join(', ')}
            />
          </label>
          <div className="wide flow">
            <div className="flex items-center justify-between">
              <label htmlFor="description">{word('Mô tả Markdown', 'Markdown description')}</label>
              <button type="button" className="text-pine" onClick={() => setPreview(!preview)}>
                {preview ? word('Soạn thảo', 'Write') : word('Xem trước', 'Preview')}
              </button>
            </div>
            {preview ? (
              <Markdown text={description || word('Chưa có mô tả.', 'No description.')} />
            ) : (
              <textarea
                id="description"
                rows={3}
                className="field"
                maxLength={12000}
                placeholder={word('**Ghi chú**, danh sách, liên kết…', '**Notes**, lists, links…')}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            )}
            {steps.map((step, i) => (
              <div key={i} className="step-row">
                <input
                  type="checkbox"
                  checked={step.done}
                  aria-label={word('Xong việc con', 'Complete step') + ' ' + (i + 1)}
                  onChange={() =>
                    setSteps(steps.map((s, j) => (i === j ? { ...s, done: !s.done } : s)))
                  }
                />
                <input
                  required
                  maxLength={255}
                  className="field"
                  value={step.title}
                  aria-label={word('Việc con', 'Step') + ' ' + (i + 1)}
                  onChange={(e) =>
                    setSteps(steps.map((s, j) => (i === j ? { ...s, title: e.target.value } : s)))
                  }
                />
                <button
                  type="button"
                  aria-label={word('Bỏ việc con', 'Remove step') + ' ' + (i + 1)}
                  onClick={() => setSteps(steps.filter((_, j) => j !== i))}
                >
                  <X />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="secondary"
              disabled={steps.length >= 60}
              onClick={() => setSteps([...steps, { title: '', done: false }])}
            >
              {word('+ Thêm việc con', '+ Add step')}
            </button>
          </div>
          {error && (
            <p className="wide" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="primary wide save-task">
            {word('Lưu công việc', 'Save task')}
          </button>
        </fieldset>
      </form>
    </Modal>
  )
}
