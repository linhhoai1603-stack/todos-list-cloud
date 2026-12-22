import { useUpdates, Calendar, Trash, MyDay, Thread, Inbox } from './Workspace'
import { CalendarDays, CalendarCheck, MessageCircle } from 'lucide-react'
import { useEffect, useState, useCallback, useRef } from 'react'
import {
  Moon,
  Sun,
  Plus,
  List,
  Columns3,
  ChartColumn,
  Users,
  History,
  Circle,
  CircleCheck,
  CircleDot,
  LogOut,
  Search,
  RefreshCw,
  UserRound,
  Pencil,
  Trash2,
  SlidersHorizontal,
  FolderPlus,
  X,
} from 'lucide-react'
import {
  api,
  request,
  tasks,
  type Team,
  type Todo,
  type Account,
  type Person,
  type Status,
  type Changes,
  type Activity,
} from './api'
import { TaskEditor, Modal, stages, priorities } from './TaskEditor'
import { Members, Details, Dashboard, Settings, dateLabel, late, roles } from './Panels'
import { EmptyList } from './Icons'
import mark from './mark.svg'
import landscape from './landscape.svg'

const nav = [
  ['list', 'Danh sách', List],
  ['board', 'Kanban', Columns3],
  ['day', 'Ngày của tôi', CalendarCheck],
  ['calendar', 'Lịch', CalendarDays],
  ['stats', 'Thống kê', ChartColumn],
  ['activity', 'Lịch sử', History],
  ['trash', 'Thùng rác', Trash2],
  ['members', 'Thành viên', Users],
] as const
type View = (typeof nav)[number][0]
type Dialog = 'settings' | 'team' | 'editor' | 'delete' | null

export function Planner({ account, onLogout }: { account: Account; onLogout: () => void }) {
  const [dark, setDark] = useState(() => localStorage.getItem('daylist.theme') === 'dark')
  const [teams, setTeams] = useState<Team[]>([])
  const [space, setSpace] = useState('')
  const version = useUpdates()
  const [thread, setThread] = useState('')
  function show(workspace: string | null, task: string) {
    setSpace(workspace || '')
    setThread(task)
  }
  const [modal, setModal] = useState<Dialog>(null)
  const [error, setError] = useState('')
  const [newName, setNewName] = useState('')
  const team = teams.find((t) => t.id === space)
  useEffect(() => {
    document.documentElement.classList.toggle('night', dark)
    localStorage.setItem('daylist.theme', dark ? 'dark' : 'light')
    return () => document.documentElement.classList.remove('night')
  }, [dark])
  useEffect(() => {
    void api
      .teams()
      .then((next) => {
        setTeams(next)
        if (space && !next.some((t) => t.id === space)) {
          setSpace('')
          setThread('')
        }
      })
      .catch((e) => setError(e.message))
  }, [version, space])
  async function createTeam() {
    try {
      const id = await request<string>('/workspaces', 'POST', { name: newName })
      setTeams(await api.teams())
      setSpace(id)
      setNewName('')
      setModal(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <main className="planner">
      <header className="topbar">
        <div className="brand">
          <img width="34" height="34" src={mark} alt="" />
          Daylist
        </div>
        <div className="spaces">
          <select
            aria-label="Không gian làm việc"
            value={space}
            onFocus={() =>
              void api
                .teams()
                .then(setTeams)
                .catch((e) => setError(e.message))
            }
            onChange={(e) => {
              setThread('')
              setSpace(e.target.value)
            }}
          >
            <option value="">Cá nhân</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <button
            className="icon-btn"
            aria-label="Tạo nhóm"
            title="Tạo nhóm"
            onClick={() => {
              setError('')
              setModal('team')
            }}
          >
            <FolderPlus />
          </button>
        </div>
        <div className="flex items-center gap-1">
          <Inbox version={version} open={show} />
          <button
            className="icon-btn"
            aria-label={dark ? 'Chế độ sáng' : 'Chế độ tối'}
            title="Đổi giao diện"
            onClick={() => setDark(!dark)}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button className="secondary" onClick={() => setModal('settings')} aria-label="Tài khoản">
            <UserRound />
            <span className="hidden max-w-32 truncate sm:block">{account.username}</span>
          </button>
          <button
            className="icon-btn"
            aria-label="Đăng xuất"
            title="Đăng xuất"
            onClick={() =>
              api
                .logout()
                .then(onLogout)
                .catch((e) => setError(e.message))
            }
          >
            <LogOut />
          </button>
        </div>
      </header>
      {modal === 'settings' && <Settings account={account} close={() => setModal(null)} />}
      {modal === 'team' && (
        <Modal name="Tạo nhóm" close={() => setModal(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void createTeam()
            }}
          >
            <label>
              Tên nhóm
              <input
                required
                autoFocus
                maxLength={64}
                className="field"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="primary mt-4 w-full">Tạo nhóm</button>
          </form>
        </Modal>
      )}
      {!modal && error && <p role="alert">{error}</p>}
      <Space
        key={space}
        version={version}
        thread={thread}
        setThread={setThread}
        jump={show}
        team={team}
        account={account}
      />
    </main>
  )
}

function Space({
  team,
  account,
  version,
  thread,
  setThread,
  jump,
}: {
  team?: Team
  account: Account
  version: number
  thread: string
  setThread: (id: string) => void
  jump: (workspace: string | null, task: string) => void
}) {
  const id = team?.id || ''
  const [view, setView] = useState<View>('list')
  const [items, setItems] = useState<Todo[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [history, setHistory] = useState<Activity[]>([])
  const [title, setTitle] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [priority, setPriority] = useState('')
  const [category, setCategory] = useState('')
  const [owner, setOwner] = useState('')
  const [more, setMore] = useState(false)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [selected, setSelected] = useState<Todo>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState('')
  const [loaded, setLoaded] = useState(false)
  const role = people.find((p) => p.id === account.id)?.role || team?.role || 'admin'
  const manage = role !== 'member'
  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    const current = ++sequence.current
    const [data, members, events] = await Promise.all([
      tasks(id).list(),
      id ? api.members(id) : [],
      tasks(id).history(),
    ])
    if (current !== sequence.current) return
    setItems(data)
    setPeople(members)
    setHistory(events)
    setLoaded(true)
  }, [id])
  const load = useCallback(async () => {
    const current = sequence.current + 1
    try {
      setError('')
      await refresh()
    } catch (e) {
      if (current !== sequence.current) return
      setError((e as Error).message)
      setItems([])
      setPeople([])
      setHistory([])
    }
  }, [refresh])
  useEffect(() => {
    void load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load, version])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 2400)
    return () => clearTimeout(timer)
  }, [notice])
  async function write(action: () => Promise<unknown>, message: string) {
    setBusy(true)
    setError('')
    try {
      await action()
      await load()
      setNotice(message)
    } finally {
      setBusy(false)
    }
  }
  function run(p: Promise<unknown>) {
    void p.catch((e) => setError(e.message))
  }
  function clear() {
    setQuery('')
    setFilter('all')
    setCategory('')
    setPriority('')
    setOwner('')
  }
  async function save(data: Changes) {
    if (selected) await write(() => tasks(id).update(selected.id, data), 'Đã lưu thay đổi.')
    else {
      await write(() => tasks(id).create(data), 'Đã thêm việc.')
      setTitle('')
      clear()
    }
  }
  function open(item?: Todo) {
    setSelected(item)
    setDialog('editor')
  }
  function move(item: Todo, status: Status) {
    if (item.status !== status && !busy)
      run(
        write(
          () => tasks(id).update(item.id, { status }),
          status === 'done' && item.recurrence !== 'none' && !item.next_created
            ? 'Đã tạo kỳ tiếp theo.'
            : 'Đã cập nhật trạng thái.',
        ),
      )
  }
  const q = query.toLocaleLowerCase('vi').trim()
  const group = items.filter(
    (t) =>
      (!priority || t.priority === priority) &&
      (!category || t.category === category) &&
      (!owner || t.assignee === owner) &&
      [t.title, t.category, ...t.tags].join(' ').toLocaleLowerCase('vi').includes(q),
  )
  const tabs: [string, string, (t: Todo) => boolean][] = [
    ['all', 'Tất cả', () => true],
    ['active', 'Cần làm', (t) => !t.completed],
    ['done', 'Đã xong', (t) => t.completed],
    ['late', 'Quá hạn', late],
  ]
  const visible = group.filter(tabs.find((t) => t[0] === filter)![2])
  const done = items.filter((t) => t.completed).length
  const work = view === 'list' || view === 'board'
  const reading = items.find((t) => t.id === thread)
  function task(t: Todo) {
    const allowed = manage || t.assignee === account.id
    const Check = t.completed ? CircleCheck : t.status === 'doing' ? CircleDot : Circle
    return (
      <li
        key={t.id}
        className={'task ' + (t.completed ? 'completed' : '')}
        draggable={view === 'board' && allowed}
        onDragStart={(e) => {
          setDrag(t.id)
          e.dataTransfer.setData('text/plain', t.id)
        }}
        onDragEnd={() => setDrag('')}
      >
        <button
          className="icon-btn check"
          disabled={!allowed || busy}
          role="checkbox"
          aria-label={t.title}
          aria-checked={t.completed}
          onClick={() => move(t, t.completed ? 'todo' : 'done')}
        >
          <Check size={22} />
        </button>
        <div className="task-content">
          <strong>{t.title}</strong>
          {t.checklist.length > 0 && (
            <small className="block text-pine">
              Việc con · {t.checklist.filter((s) => s.done).length}/{t.checklist.length} ·{' '}
              {Math.round((t.checklist.filter((s) => s.done).length * 100) / t.checklist.length)}%
            </small>
          )}
          <Details item={t} people={people} />
        </div>
        <div className="task-actions">
          <button
            className="icon-btn"
            aria-label={'Trao đổi ' + t.title}
            title="Mô tả và bình luận"
            onClick={() => setThread(t.id)}
          >
            <MessageCircle />
          </button>
          <select
            aria-label={'Trạng thái ' + t.title}
            value={t.status}
            disabled={!allowed || busy}
            onChange={(e) => move(t, e.target.value as Status)}
          >
            {Object.entries(stages).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          {manage && (
            <>
              <button className="icon-btn" aria-label="Sửa" title="Sửa" onClick={() => open(t)}>
                <Pencil />
              </button>
              <button
                className="icon-btn"
                aria-label="Xóa"
                title="Xóa"
                onClick={() => {
                  setSelected(t)
                  setDialog('delete')
                }}
              >
                <Trash2 />
              </button>
            </>
          )}
        </div>
        {dialog === 'delete' && selected?.id === t.id && (
          <Modal name="Xóa công việc?" close={() => setDialog(null)}>
            <p className="mb-4 break-words">{t.title}</p>
            <p className="mb-4 text-muted">Có thể khôi phục từ Thùng rác trong 30 ngày.</p>
            <button
              disabled={busy}
              className="primary w-full bg-red-700"
              onClick={() => {
                setDialog(null)
                run(write(() => tasks(id).remove(t.id), 'Đã xóa việc.'))
              }}
            >
              Xóa việc
            </button>
          </Modal>
        )}
      </li>
    )
  }
  return (
    <>
      <section className="cover">
        <img src={landscape} alt="" />
        <div>
          <span>
            {team
              ? roles[role]
              : new Date().toLocaleDateString('vi-VN', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                })}
          </span>
          <h1>{team?.name || 'Việc cần làm'}</h1>
          <p>
            Đã hoàn thành {done} / {items.length} việc
          </p>
          <progress value={done} max={items.length || 1} />
        </div>
      </section>
      <nav>
        {nav
          .filter(([k]) => (k !== 'members' || team) && (k !== 'trash' || manage))
          .map(([k, label, Icon]) => (
            <button
              key={k}
              aria-pressed={view === k}
              onClick={() => {
                setView(k)
                setFilter('all')
                void load()
              }}
            >
              <Icon />
              {label}
            </button>
          ))}
        <button
          className="ml-auto"
          title="Tải lại"
          aria-label="Tải lại"
          onClick={() => void load()}
        >
          <RefreshCw />
        </button>
      </nav>
      {error && <p role="alert">{error}</p>}
      {work && (
        <>
          {manage && (
            <form
              className="panel quick"
              onSubmit={(e) => {
                e.preventDefault()
                if (title.trim())
                  run(
                    write(() => tasks(id).create({ title }), 'Đã thêm việc.').then(() => {
                      setTitle('')
                      clear()
                    }),
                  )
                else open()
              }}
            >
              <input
                disabled={!loaded || busy}
                maxLength={255}
                value={title}
                aria-label="Việc mới"
                placeholder="Nhập việc rồi nhấn Enter"
                onChange={(e) => setTitle(e.target.value)}
              />
              <button type="button" className="secondary" onClick={() => open()}>
                <SlidersHorizontal />
                Chi tiết
              </button>
              <button className="primary" disabled={busy || !loaded} aria-label="Thêm">
                <Plus />
                <span className="hidden sm:inline">Thêm</span>
              </button>
            </form>
          )}
          <div className="tools">
            <label className="search">
              <Search />
              <input
                type="search"
                value={query}
                placeholder="Tìm việc, thẻ…"
                aria-label="Tìm công việc"
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {view === 'list' && (
              <div className="tabs">
                {tabs.map(([key, label, match]) => (
                  <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                    {label} <small>{group.filter(match).length}</small>
                  </button>
                ))}
              </div>
            )}
            <button className="secondary" aria-pressed={more} onClick={() => setMore(!more)}>
              <SlidersHorizontal />
              Lọc{priority || category || owner ? ' •' : ''}
            </button>
          </div>
          {more && (
            <div className="flex flex-wrap items-center gap-3 pb-4">
              <select
                aria-label="Lọc ưu tiên"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
              >
                <option value="">Mọi ưu tiên</option>
                {Object.entries(priorities).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                aria-label="Lọc danh mục"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">Mọi danh mục</option>
                {[...new Set(items.map((t) => t.category).filter(Boolean))].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              {team && (
                <select
                  aria-label="Lọc người nhận"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                >
                  <option value="">Mọi thành viên</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.username}
                    </option>
                  ))}
                </select>
              )}
              <button onClick={clear} className="secondary">
                Đặt lại
              </button>
            </div>
          )}
          {view === 'board' ? (
            <div className="board">
              {Object.entries(stages).map(([status, name]) => {
                const cards = visible.filter((t) => t.status === status)
                return (
                  <section
                    className={status}
                    key={status}
                    onDragOver={(e) => {
                      if (drag) e.preventDefault()
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      const item = items.find((t) => t.id === drag)
                      if (item) move(item, status as Status)
                      setDrag('')
                    }}
                  >
                    <h2>
                      {name} <small>{cards.length}</small>
                    </h2>
                    <ul>{cards.map(task)}</ul>
                    {!cards.length && <p>Kéo công việc vào đây</p>}
                  </section>
                )
              })}
            </div>
          ) : visible.length ? (
            <ul className="panel divide-y divide-line">{visible.map(task)}</ul>
          ) : (
            <div className="panel grid justify-items-center gap-3 p-8 text-center">
              <EmptyList />
              <h2>
                {!loaded
                  ? 'Đang tải…'
                  : items.length
                    ? 'Không có việc phù hợp'
                    : 'Chưa có việc nào'}
              </h2>
              {items.length > 0 ? (
                <button onClick={clear} className="secondary">
                  Xóa bộ lọc
                </button>
              ) : (
                <p className="text-sm text-muted">
                  {manage ? 'Thêm việc đầu tiên để bắt đầu nhé.' : 'Nhóm chưa có công việc.'}
                </p>
              )}
            </div>
          )}
        </>
      )}
      {view === 'day' && <MyDay version={version} open={jump} />}
      {view === 'calendar' && (
        <Calendar
          items={items}
          manage={manage}
          open={setThread}
          reschedule={(t, due_at) =>
            run(write(() => tasks(id).update(t.id, { due_at }), 'Đã đổi hạn.'))
          }
        />
      )}
      {view === 'trash' && manage && <Trash id={id} version={version} refresh={refresh} />}
      {reading && (
        <Thread
          key={reading.id}
          version={version}
          id={id}
          task={reading}
          people={people}
          manage={manage}
          refresh={refresh}
          close={() => setThread('')}
        />
      )}
      {view === 'stats' && <Dashboard items={items} />}
      {view === 'members' && (
        <Members id={id} people={people} admin={role === 'admin'} reload={refresh} />
      )}
      {view === 'activity' && (
        <section className="panel p-6">
          <h2>Lịch sử hoạt động</h2>
          {!history.length && <p className="pt-3">Chưa có hoạt động.</p>}
          {history.map((event) => (
            <div className="event" key={event.id}>
              <div>
                <strong>{event.actor}</strong> · {event.action}
                <p>{event.detail}</p>
              </div>
              <time>{dateLabel(event.at)}</time>
            </div>
          ))}
        </section>
      )}
      {dialog === 'editor' && (
        <TaskEditor
          item={selected}
          initial={title}
          people={people}
          close={() => setDialog(null)}
          save={save}
        />
      )}
      {notice && (
        <div role="status" className="toast">
          {notice}
          <button onClick={() => setNotice('')} aria-label="Đóng">
            <X />
          </button>
        </div>
      )}
    </>
  )
}
