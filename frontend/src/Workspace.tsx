import { t as word, english as englishLang } from './locale'
import { useEffect, useState } from 'react'
import { Bell, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { endpoint, request, tasks, type Todo, type Person } from './api'
import { dateLabel } from './Panels'
import { Modal, priorities } from './TaskEditor'
import { Markdown } from './Markdown'
import { serverText } from './locale'

type Open = (workspace: string | null, task: string) => void
type Alert = {
  id: number
  at: string
  actor: string
  task: string
  workspace: string
  title: string
  reason: string
  seen: boolean
}
type Due = {
  id: string
  title: string
  workspace: string | null
  name: string | null
  due_at: string
  priority: Todo['priority']
}

export function useUpdates() {
  const [version, bump] = useState(0)
  useEffect(() => {
    let active = true,
      socket: WebSocket | undefined,
      timeout: number,
      refresh: number
    function changed() {
      clearTimeout(refresh)
      refresh = window.setTimeout(() => bump((v) => v + 1), 250)
    }
    function connect() {
      const url = new URL(endpoint + '/events', location.href)
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
      const ws = new WebSocket(url)
      socket = ws
      ws.onopen = changed
      ws.onmessage = changed
      ws.onclose = () => {
        if (active) timeout = window.setTimeout(connect, 5000)
      }
    }
    connect()
    const fallback = window.setInterval(() => {
      if (socket?.readyState !== WebSocket.OPEN && document.visibilityState === 'visible') changed()
    }, 30000)
    return () => {
      active = false
      clearTimeout(timeout)
      clearTimeout(refresh)
      clearInterval(fallback)
      socket?.close()
    }
  }, [])
  return version
}

function useRows<T>(query: () => Promise<T[]>, version: number, scope: string) {
  const [rows, set] = useState<T[]>([])
  const [error, fail] = useState('')
  useEffect(() => {
    let active = true
    query()
      .then((data) => {
        if (active) {
          set(data)
          fail('')
        }
      })
      .catch((e) => {
        if (active) {
          set([])
          fail(e.message)
        }
      })
    return () => {
      active = false
    }
  }, [version, scope])
  return { rows, set, error, fail }
}

export function Inbox({ version, open }: { version: number; open: Open }) {
  const [show, setShow] = useState(false)
  const { rows, set, error, fail } = useRows(
    () => request<Alert[]>('/notifications'),
    version + Number(show),
    '',
  )
  const count = rows.filter((a) => !a.seen).length
  return (
    <>
      <button
        className="icon-btn relative"
        aria-label={word('Thông báo', 'Notifications')}
        title={word('Thông báo', 'Notifications')}
        onClick={() => setShow(true)}
      >
        <Bell />
        {count > 0 && <small className="alert-count">{count}</small>}
      </button>
      {show && (
        <Modal name={word('Thông báo', 'Notifications')} close={() => setShow(false)}>
          {error && <p role="alert">{error}</p>}
          {count > 0 && (
            <button
              className="secondary"
              onClick={() =>
                request('/notifications', 'POST')
                  .then(() => set(rows.map((r) => ({ ...r, seen: true }))))
                  .catch((e) => fail(e.message))
              }
            >
              {word('Đánh dấu đã đọc', 'Mark as read')}
            </button>
          )}
          {!rows.length && <p>{word('Chưa có thông báo.', 'No notifications.')}</p>}
          {rows.map((r) => (
            <button
              className={'feed-row ' + (!r.seen ? 'unread' : '')}
              key={r.id}
              onClick={() => {
                setShow(false)
                open(r.workspace, r.task)
              }}
            >
              <small>
                @{r.actor} {serverText(r.reason)} · {dateLabel(r.at)}
              </small>
              <strong>{r.title}</strong>
            </button>
          ))}
        </Modal>
      )}
    </>
  )
}

export function MyDay({ version, open }: { version: number; open: Open }) {
  const { rows, error } = useRows(() => request<Due[]>('/agenda'), version, '')
  const [now, tick] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)
  const horizon = new Date(midnight)
  horizon.setDate(horizon.getDate() + 7)
  const limits = [-Infinity, now, +midnight, +horizon]
  return (
    <section className="panel p-5">
      <h2>{word('Ngày của tôi', 'My Day')}</h2>
      <p className="text-sm text-muted">
        {word(
          'Việc cá nhân và việc được giao ở tất cả các nhóm.',
          'Personal tasks and assignments across all teams.',
        )}
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="my-4 rounded-xl bg-mint p-4">
        <h3 className="font-bold">
          {word('Bản tin sáng · 3 việc ưu tiên', 'Morning briefing · Top 3')}
        </h3>
        {rows
          .filter((r) => Date.parse(r.due_at) < +midnight)
          .sort(
            (a, b) =>
              Number(b.priority === 'urgent') - Number(a.priority === 'urgent') ||
              Number(b.priority === 'high') - Number(a.priority === 'high') ||
              Date.parse(a.due_at) - Date.parse(b.due_at),
          )
          .slice(0, 3)
          .map((r) => (
            <button className="feed-row" key={r.id} onClick={() => open(r.workspace, r.id)}>
              {r.title}
              <small>{dateLabel(r.due_at)}</small>
            </button>
          ))}
        {!rows.some((r) => Date.parse(r.due_at) < +midnight) && (
          <p>{word('Hôm nay không có hạn cần xử lý.', 'Nothing due today.')}</p>
        )}
      </div>
      {[
        word('Quá hạn', 'Overdue'),
        word('Còn lại hôm nay', 'Later today'),
        word('7 ngày tới', 'Next 7 days'),
      ].map((label, i) => {
        const tasks = rows.filter(
          (r) => Date.parse(r.due_at) >= limits[i] && Date.parse(r.due_at) < limits[i + 1],
        )
        return (
          <div className="mt-5" key={label}>
            <h3 className="font-semibold">
              {label} · {tasks.length}
            </h3>
            {tasks.map((r) => (
              <button className="feed-row" key={r.id} onClick={() => open(r.workspace, r.id)}>
                <strong>{r.title}</strong>
                <small>
                  {r.name || word('Cá nhân', 'Personal')} · {dateLabel(r.due_at)} ·{' '}
                  {priorities[r.priority]}
                </small>
              </button>
            ))}
          </div>
        )
      })}
    </section>
  )
}

export function Trash({
  id,
  version,
  refresh,
}: {
  id: string
  version: number
  refresh: () => Promise<void>
}) {
  const [revision, update] = useState(0)
  const { rows, error, fail } = useRows(tasks(id).trash, version + revision, id)
  return (
    <section className="panel p-5">
      <h2>{word('Thùng rác', 'Trash')}</h2>
      <p className="text-sm text-muted">
        {word(
          'Có thể khôi phục trong 30 ngày kể từ khi xóa.',
          'Restore tasks for up to 30 days after deletion.',
        )}
      </p>
      {error && <p role="alert">{error}</p>}
      {!rows.length && <p className="mt-5">{word('Thùng rác trống.', 'Trash is empty.')}</p>}
      {rows.map((r) => (
        <div className="event" key={r.id}>
          <div>
            <strong>{r.title}</strong>
            <p>
              {word('Hết hạn', 'Expires')} {dateLabel(r.expires)}
            </p>
          </div>
          <button
            className="secondary"
            onClick={() =>
              tasks(id)
                .restore(r.id)
                .then(() => {
                  update((v) => v + 1)
                  return refresh()
                })
                .catch((e) => fail(e.message))
            }
          >
            <RotateCcw />
            {word('Khôi phục', 'Restore')}
          </button>
        </div>
      ))}
    </section>
  )
}

export function Thread({
  id,
  task,
  people,
  version,
  close,
  manage,
  refresh,
}: {
  id: string
  task: Todo
  people: Person[]
  version: number
  close: () => void
  manage: boolean
  refresh: () => Promise<void>
}) {
  const [draft, edit] = useState('')
  const [busy, lock] = useState(false)
  const [revision, bump] = useState(0)
  const { rows, error, fail } = useRows(
    () => tasks(id).comments(task.id),
    version + revision,
    task.id,
  )
  async function perform(fn: () => Promise<unknown>) {
    lock(true)
    try {
      await fn()
      bump((v) => v + 1)
    } catch (e) {
      fail((e as Error).message)
    } finally {
      lock(false)
    }
  }
  return (
    <Modal name={word('Chi tiết và bình luận', 'Details and comments')} close={close}>
      <h3 className="break-words font-semibold">{task.title}</h3>
      {task.description && <Markdown text={task.description} />}
      {task.checklist.map((s, i) => (
        <label key={i} className="step-row">
          <input
            disabled={!manage || busy}
            type="checkbox"
            checked={s.done}
            onChange={() =>
              perform(async () => {
                await tasks(id).update(task.id, {
                  checklist: task.checklist.map((a, j) => (i === j ? { ...a, done: !a.done } : a)),
                })
                await refresh()
              })
            }
          />
          <span className={s.done ? 'line-through' : ''}>{s.title}</span>
        </label>
      ))}
      <h3 className="mt-5 font-semibold">
        {word('Bình luận ·', 'Comments ·')} {rows.length}
      </h3>
      {rows.map((row) => (
        <article className="feed-row" key={row.id}>
          <small>
            @{row.author} · {dateLabel(row.at)}
          </small>
          <p className="whitespace-pre-wrap">{row.body}</p>
        </article>
      ))}
      {error && <p role="alert">{error}</p>}
      <form
        className="flow mt-4"
        onSubmit={(e) => {
          e.preventDefault()
          void perform(async () => {
            await tasks(id).comment(task.id, draft)
            edit('')
          })
        }}
      >
        <textarea
          className="field"
          aria-label={word('Bình luận mới', 'New comment')}
          rows={2}
          maxLength={2000}
          required
          placeholder={word('Viết bình luận…', 'Write a comment…')}
          value={draft}
          onChange={(e) => edit(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          {people.map((p) => (
            <button
              type="button"
              className="text-sm text-pine"
              key={p.id}
              onClick={() =>
                edit(draft.trimEnd() + (draft.trim() ? ' ' : '') + '@' + p.username + ' ')
              }
            >
              @{p.username}
            </button>
          ))}
        </div>
        <button className="primary" disabled={busy || !draft.trim()}>
          {word('Gửi bình luận', 'Send comment')}
        </button>
      </form>
    </Modal>
  )
}

import { TimeBlocks } from './TimeBlocks'
export function Calendar({
  personal,
  items,
  manage,
  open,
  reschedule,
}: {
  items: Todo[]
  manage: boolean
  open: (id: string) => void
  personal: boolean
  reschedule: (t: Todo, due: string) => void
}) {
  const [date, select] = useState(new Date())
  const first = new Date(date.getFullYear(), date.getMonth(), 1)
  const offset = (first.getDay() + 6) % 7
  function change(months: number) {
    select(new Date(first.getFullYear(), first.getMonth() + months, 1))
  }
  const groups = new Map<string, Todo[]>()
  for (const t of items)
    if (t.due_at) {
      const k = new Date(t.due_at).toDateString()
      groups.set(k, [...(groups.get(k) || []), t])
    }
  const selected = groups.get(date.toDateString()) || []
  return (
    <section className="panel p-4">
      <div className="mb-3 flex items-center gap-2">
        <button
          className="icon-btn"
          aria-label={word('Tháng trước', 'Previous month')}
          onClick={() => change(-1)}
        >
          <ChevronLeft />
        </button>
        <strong>
          {word('Tháng', 'Month')} {date.getMonth() + 1} · {date.getFullYear()}
        </strong>
        <button
          className="icon-btn"
          aria-label={word('Tháng sau', 'Next month')}
          onClick={() => change(1)}
        >
          <ChevronRight />
        </button>
        <button className="secondary ml-auto" onClick={() => select(new Date())}>
          {word('Hôm nay', 'Today')}
        </button>
      </div>
      <div className="month">
        {[
          word('T2', 'Mon'),
          word('T3', 'Tue'),
          word('T4', 'Wed'),
          word('T5', 'Thu'),
          word('T6', 'Fri'),
          word('T7', 'Sat'),
          word('CN', 'Sun'),
        ].map((d) => (
          <small key={d}>{d}</small>
        ))}
        {Array.from({ length: 42 }, (_, i) => {
          const d = new Date(first.getFullYear(), first.getMonth(), i - offset + 1)
          const tasks = groups.get(d.toDateString()) || []
          return (
            <button
              key={i}
              aria-label={d.toLocaleDateString(englishLang ? 'en-US' : 'vi-VN')}
              className={d.getMonth() !== date.getMonth() ? 'dim' : ''}
              aria-pressed={d.toDateString() === date.toDateString()}
              onClick={() => select(d)}
              onDragOver={(e) => {
                if (manage) e.preventDefault()
              }}
              onDrop={(e) => {
                e.preventDefault()
                const t = items.find((t) => t.id === e.dataTransfer.getData('text/daylist'))
                if (!t?.due_at || !manage) return
                const due = new Date(t.due_at)
                due.setFullYear(d.getFullYear(), d.getMonth(), d.getDate())
                reschedule(t, due.toISOString())
                select(d)
              }}
            >
              {d.getDate()} {tasks.length > 0 && <small>{tasks.length}</small>}
              {tasks.slice(0, 2).map((t) => (
                <span
                  key={t.id}
                  draggable={manage}
                  onDragStart={(e) => e.dataTransfer.setData('text/daylist', t.id)}
                >
                  {t.title}
                </span>
              ))}
            </button>
          )
        })}
      </div>
      <h3 className="mt-4 font-semibold">
        {date.toLocaleDateString(englishLang ? 'en-US' : 'vi-VN')} · {selected.length}{' '}
        {word('việc', 'tasks')}
      </h3>
      {manage && (
        <p className="text-sm text-muted">
          {word(
            'Kéo tên việc sang ngày khác để đổi hạn. Giờ được giữ theo thiết bị.',
            'Drag a task to a new date to reschedule it. Local time is preserved.',
          )}
        </p>
      )}
      {personal && <TimeBlocks date={date} items={items} />}
      {selected.map((t) => (
        <button key={t.id} className="feed-row" onClick={() => open(t.id)}>
          <strong>{t.title}</strong>
          <small>{dateLabel(t.due_at!)}</small>
        </button>
      ))}
    </section>
  )
}
