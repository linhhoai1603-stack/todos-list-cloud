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
