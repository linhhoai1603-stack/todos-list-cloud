import { Markdown } from './Markdown'
import { useState, useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Changes, Person, Todo } from './api'

export const priorities = { low: 'Thấp', medium: 'Vừa', high: 'Cao', urgent: 'Khẩn cấp' }
export const stages = { todo: 'Cần làm', doing: 'Đang làm', done: 'Đã xong' }
export const repeats = {
  none: 'Không lặp',
  daily: 'Hàng ngày',
  weekly: 'Hàng tuần',
  monthly: 'Hàng tháng',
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
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} onCancel={close} aria-label={name}>
      <header className="mb-5 flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold">{name}</h2>
        <button type="button" className="icon-btn" aria-label="Đóng" onClick={close}>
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
    <Modal name={item ? 'Sửa công việc' : 'Thêm công việc'} close={close}>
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
            Tên công việc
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
            Trạng thái
            <select className="field" name="status" defaultValue={item?.status}>
              {Object.entries(stages).map(([key, value]) => (
                <option key={key} value={key}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label>
            Ưu tiên
            <select className="field" name="priority" defaultValue={item?.priority || 'medium'}>
              {Object.entries(priorities).map(([key, value]) => (
                <option key={key} value={key}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="wide">
            Hạn hoàn thành
            <input
              className="field"
              type="datetime-local"
              value={due}
              onChange={(e) => setDue(e.target.value)}
            />
          </label>
          <label>
            Lặp khi hoàn thành
            <select disabled={!due} className="field" name="repeat" defaultValue={item?.recurrence}>
              {Object.entries(repeats).map(([key, value]) => (
                <option key={key} value={key}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label>
            Nhắc qua Telegram
            <select
              disabled={!due}
              className="field"
              name="reminder"
              defaultValue={item?.remind_minutes ?? ''}
            >
              <option value="">Không nhắc</option>
              <option value="0">Đúng hạn</option>
              <option value="15">Trước 15 phút</option>
              <option value="60">Trước 1 giờ</option>
              <option value="1440">Trước 1 ngày</option>
            </select>
          </label>
          <small className="wide text-muted">
            Chọn hạn để bật lặp và nhắc việc. Người nhận cần kết nối Telegram trong Tài khoản.
          </small>
          {people.length > 0 && (
            <label className="wide">
              Giao cho
              <select className="field" name="assignee" defaultValue={item?.assignee ?? ''}>
                <option value="">Chưa giao</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.username}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Danh mục
            <input
              name="category"
              maxLength={48}
              className="field"
              placeholder="Học tập"
              defaultValue={item?.category}
            />
          </label>
          <label>
            Thẻ, cách nhau bởi dấu phẩy
            <input
              name="tags"
              className="field"
              placeholder="AWS, DevOps"
              defaultValue={item?.tags.join(', ')}
            />
          </label>
          <div className="wide flow">
            <div className="flex items-center justify-between">
              <label htmlFor="description">Mô tả Markdown</label>
              <button type="button" className="text-pine" onClick={() => setPreview(!preview)}>
                {preview ? 'Soạn thảo' : 'Xem trước'}
              </button>
            </div>
            {preview ? (
              <Markdown text={description || 'Chưa có mô tả.'} />
            ) : (
              <textarea
                id="description"
                rows={3}
                className="field"
                maxLength={12000}
                placeholder="**Ghi chú**, danh sách, liên kết…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            )}
            {steps.map((step, i) => (
              <div key={i} className="step-row">
                <input
                  type="checkbox"
                  checked={step.done}
                  aria-label={'Xong việc con ' + (i + 1)}
                  onChange={() =>
                    setSteps(steps.map((s, j) => (i === j ? { ...s, done: !s.done } : s)))
                  }
                />
                <input
                  required
                  maxLength={255}
                  className="field"
                  value={step.title}
                  aria-label={'Việc con ' + (i + 1)}
                  onChange={(e) =>
                    setSteps(steps.map((s, j) => (i === j ? { ...s, title: e.target.value } : s)))
                  }
                />
                <button
                  type="button"
                  aria-label={'Bỏ việc con ' + (i + 1)}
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
              + Thêm việc con
            </button>
          </div>
          {error && (
            <p className="wide" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="primary wide">
            Lưu công việc
          </button>
        </fieldset>
      </form>
    </Modal>
  )
}
