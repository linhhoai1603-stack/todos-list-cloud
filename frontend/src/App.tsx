import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, type Todo } from './api'
import { EmptyList, Icon } from './Icons'
import mark from './mark.svg'
import landscape from './landscape.svg'

const filters = ['All', 'Active', 'Completed'] as const
type Filter = (typeof filters)[number]
type Notice = { text: string; error?: boolean }

const empty = {
  All: ['Chưa có việc nào', 'Thêm việc đầu tiên để bắt đầu nhé.'],
  Active: ['Không còn việc đang làm', 'Các việc chưa hoàn thành sẽ xuất hiện ở đây.'],
  Completed: ['Chưa có việc hoàn thành', 'Đánh dấu vào ô tròn khi bạn làm xong một việc.'],
}

function Summary({ done, total }: { done: number; total: number }) {
  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-[#daefe5] px-6 py-8 sm:px-10 sm:py-10">
      <img
        src={landscape}
        alt=""
        className="absolute inset-y-0 right-0 -z-10 h-full w-full min-w-[610px] max-sm:translate-x-[14%]"
      />
      <div className="absolute inset-0 -z-10 bg-linear-to-r from-[#daefe5] via-[#daefe5]/90 to-transparent sm:hidden" />
      <h1 className="text-[28px] font-bold tracking-tight sm:text-4xl">Việc cần làm</h1>
      <p className="mt-3 text-sm font-medium text-[#315f52]">
        Đã hoàn thành {done} / {total} việc
      </p>
      <div className="mt-3 h-2 w-44 overflow-hidden rounded-full bg-white/90 sm:w-60" aria-hidden="true">
        <div
          className="h-full rounded-full bg-pine transition-[width]"
          style={{ width: (total ? (done * 100) / total : 0) + '%' }}
        />
      </div>
    </section>
  )
}

interface RowProps {
  todo: Todo
  update: (data: { title: string } | { completed: boolean }) => Promise<boolean>
  remove: () => void
}

function TaskRow({ todo, update, remove }: RowProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (draft?.trim() && (await update({ title: draft.trim() }))) setDraft(null)
  }

  if (draft !== null)
    return (
      <li>
        <form className="flex items-center gap-2 px-4 py-3" onSubmit={save}>
          <input
            className="min-w-0 flex-1 rounded-lg border border-line px-3 py-2"
            autoFocus
            aria-label="Sửa tiêu đề"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setDraft(null)
            }}
          />
          <button className="primary h-10" disabled={!draft.trim()}>
            Lưu
          </button>
          <button className="icon-btn" type="button" aria-label="Hủy sửa" onClick={() => setDraft(null)}>
            <Icon name="close" />
          </button>
        </form>
      </li>
    )

  return (
    <li className="flex items-center gap-1 px-3 py-3 sm:px-5">
      <button
        className="icon-btn"
        role="checkbox"
        aria-checked={todo.completed}
        aria-label={todo.title}
        onClick={() => update({ completed: !todo.completed })}
      >
        <span
          className={
            'grid size-[22px] place-items-center rounded-full border-2 ' +
            (todo.completed ? 'border-pine bg-pine text-white' : 'border-[#89aa9e]')
          }
        >
          {todo.completed && <Icon name="check" size={16} />}
        </span>
      </button>
      <span
        className={
          'min-w-0 flex-1 px-1 text-[15px] wrap-anywhere ' +
          (todo.completed ? 'text-muted line-through' : '')
        }
      >
        {todo.title}
      </span>
      {confirm ? (
        <>
          <button
            className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 hover:bg-red-100"
            onClick={remove}
          >
            Xóa việc
          </button>
          <button className="icon-btn" aria-label="Hủy xóa" onClick={() => setConfirm(false)}>
            <Icon name="close" />
          </button>
        </>
      ) : (
        <>
          <button className="icon-btn" aria-label="Sửa" onClick={() => setDraft(todo.title)}>
            <Icon name="edit" />
          </button>
          <button
            className="icon-btn hover:bg-red-50 hover:text-red-700"
            aria-label="Xóa"
            onClick={() => setConfirm(true)}
          >
            <Icon name="delete" />
          </button>
        </>
      )}
    </li>
  )
}

export default function App() {
  const [items, setItems] = useState<Todo[]>([])
  const [filter, setFilter] = useState<Filter>('All')
  const [title, setTitle] = useState('')
  const [search, setSearch] = useState('')
  const titleInput = useRef<HTMLInputElement>(null)
  const [missingTitle, setMissingTitle] = useState(false)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(true)
  const [notice, setNotice] = useState<Notice | null>(null)

  async function run(action: () => Promise<void>, message?: string) {
    setBusy(true)
    setNotice(null)
    try {
      await action()
      if (message) setNotice({ text: message })
      return true
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Đã xảy ra lỗi.', error: true })
      return false
    } finally {
      setBusy(false)
    }
  }

  function load(manual = false) {
    return run(
      async () => {
        setItems(await api.list())
        setReady(true)
      },
      manual ? 'Đã tải lại danh sách.' : undefined,
    )
  }

  useEffect(() => {
    void load()
  }, [])
  useEffect(() => {
    if (!notice || notice.error) return
    const timer = window.setTimeout(() => setNotice(null), 2600)
    return () => clearTimeout(timer)
  }, [notice])

  function create(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) {
      setNotice(null)
      setMissingTitle(true)
      titleInput.current?.focus()
      return
    }
    void run(async () => {
      const task = await api.create(title.trim())
      setItems((prev) => [task, ...prev])
      setTitle('')
      setSearch('')
      if (filter === 'Completed') setFilter('All')
    }, 'Đã thêm việc.')
  }

  const query = search.trim().toLocaleLowerCase('vi')
  const done = items.filter((t) => t.completed).length
  const counts = { All: items.length, Active: items.length - done, Completed: done }
  const visible = items.filter((t) =>
    (filter === 'All' || t.completed === (filter === 'Completed')) &&
    t.title.toLocaleLowerCase('vi').includes(query),
  )
  const date = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <main className="mx-auto max-w-[848px] px-4 pt-6 pb-28 sm:px-6 sm:pt-10">
      <header className="mb-6 flex items-center gap-2 sm:mb-8">
        <img src={mark} alt="" width="36" height="36" />
        <span className="mr-auto text-[24px] font-bold tracking-tight">Daylist</span>
        <span className="hidden items-center gap-2 text-sm text-muted min-[470px]:flex">
          <Icon name="calendar" />
          {date}
        </span>
        <button
          className="icon-btn ml-2 border border-line bg-white"
          aria-label="Tải lại danh sách"
          disabled={busy}
          onClick={() => load(true)}
        >
          <Icon name="refresh" />
        </button>
      </header>
      <Summary done={done} total={items.length} />
      <fieldset className="mt-5 min-w-0 space-y-5" disabled={busy || !ready} aria-busy={busy}>
        <form onSubmit={create}>
          <div className="panel flex items-center gap-2 rounded-2xl p-2.5 pl-5 focus-within:border-pine has-aria-invalid:border-red-600">
            <input
              ref={titleInput}
              aria-label="Việc mới"
              aria-invalid={missingTitle}
              aria-describedby={missingTitle ? 'title-error' : undefined}
              placeholder="Nhập việc rồi nhấn Enter"
              enterKeyHint="done"
              className="h-11 min-w-0 flex-1 placeholder:text-muted focus-visible:outline-none"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                if (e.target.value.trim()) setMissingTitle(false)
              }}
            />
            <button type="submit" className="primary disabled:opacity-50">
              <Icon name="add" size={20} />
              Thêm
            </button>
          </div>
          {missingTitle && (
            <p id="title-error" role="alert" className="mt-2 px-3 text-sm text-red-800">
              Hãy nhập tên việc cần làm trước khi thêm.
            </p>
          )}
        </form>
        <section className="panel">
          <div className="flex items-center gap-3 border-b border-line px-5 py-3">
            <input type="search" aria-label="Tìm công việc" placeholder="Tìm theo tên công việc…"
              className="min-w-0 flex-1 py-1 text-sm placeholder:text-muted"
              value={search} onChange={(event) => setSearch(event.target.value)} />
            {query && <span role="status" className="text-xs text-muted">{visible.length} kết quả</span>}
          </div>
          <div
            className="flex justify-between gap-1 border-b border-line px-2 py-3 sm:justify-start sm:gap-3 sm:px-5"
            role="group"
            aria-label="Lọc trạng thái"
          >
            {filters.map((key) => (
              <button
                key={key}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className="flex items-center gap-1 rounded-xl px-2 py-2.5 text-xs font-semibold text-muted hover:bg-[#f3f8f5] aria-pressed:bg-mint aria-pressed:text-pine sm:gap-2 sm:px-4 sm:text-sm"
              >
                {{ All: 'Tất cả', Active: 'Cần làm', Completed: 'Đã xong' }[key]}
                <span className="rounded-full px-1 text-[11px] tabular-nums sm:text-xs">
                  {counts[key]}
                </span>
              </button>
            ))}
          </div>
          {!ready ? (
            <p className="py-14 text-center text-sm text-muted">
              {busy ? 'Đang tải…' : 'Hãy bấm nút tải lại ở phía trên.'}
            </p>
          ) : visible.length ? (
            <ul className="divide-y divide-line">
              {visible.map((todo) => (
                <TaskRow
                  key={todo.id}
                  todo={todo}
                  update={(changes) =>
                    run(async () => {
                      const saved = await api.update(todo.id, changes)
                      setItems((prev) => prev.map((t) => (t.id === saved.id ? saved : t)))
                    }, 'Đã cập nhật việc.')
                  }
                  remove={() =>
                    run(async () => {
                      await api.remove(todo.id)
                      setItems((prev) => prev.filter((t) => t.id !== todo.id))
                    }, 'Đã xóa việc.')
                  }
                />
              ))}
            </ul>
          ) : query ? (
            <div className="p-8 text-center">
              <p>Không tìm thấy việc phù hợp trong nhóm này.</p>
              <button type="button" className="mt-3 font-semibold text-pine" onClick={() => setSearch('')}>Xóa tìm kiếm</button>
            </div>
          ) : (
            <div className="flex flex-col items-center px-6 py-12 text-center">
              <EmptyList />
              <h2 className="mt-4 font-semibold">{empty[filter][0]}</h2>
              <p className="mt-2 text-sm text-muted">{empty[filter][1]}</p>
            </div>
          )}
        </section>
      </fieldset>
      {notice && (
        <div
          role={notice.error ? 'alert' : 'status'}
          className={
            'fixed bottom-6 left-1/2 flex w-max max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-2xl py-2 pr-2 pl-5 text-sm text-white shadow-lg ' +
            (notice.error ? 'bg-red-900' : 'bg-ink')
          }
        >
          {!notice.error && <Icon name="check" />}
          {notice.text}
          <button
            className="icon-btn text-white hover:bg-white/20 hover:text-white"
            aria-label="Đóng thông báo"
            onClick={() => setNotice(null)}
          >
            <Icon name="close" />
          </button>
        </div>
      )}
    </main>
  )
}
