import './planner.css'
import { parseGoal } from './Assistant'
import { DailyList } from './DailyList'
import { t as word, english as englishLang } from './locale'
import { useUpdates, Calendar, Trash, MyDay, Thread, Inbox } from './Workspace'
import { CalendarDays, CalendarCheck, MessageCircle } from 'lucide-react'
import { useEffect, useState, useCallback, useRef } from 'react'
import {
  MoreHorizontal,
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
import { Garden } from './Garden'
import { serverText } from './locale'
import { Studio, type Page } from './StudioNav'
import { useStudio } from './studio'
import { cacheList } from './Offline'
import './layout.css'

const nav = [
  ['list', word('Danh sách', 'List'), List],
  ['board', 'Kanban', Columns3],
  ['day', word('Ngày của tôi', 'My Day'), CalendarCheck],
  ['calendar', word('Lịch', 'Calendar'), CalendarDays],
  ['stats', word('Thống kê', 'Stats'), ChartColumn],
  ['activity', word('Lịch sử', 'History'), History],
  ['trash', word('Thùng rác', 'Trash'), Trash2],
  ['members', word('Thành viên', 'Members'), Users],
] as const
type View = (typeof nav)[number][0]
type Dialog = 'settings' | 'team' | 'editor' | 'delete' | null

export function Planner({ account, onLogout }: { account: Account; onLogout: () => void }) {
  const [dark, setDark] = useState(() => localStorage.getItem('daylist.theme') === 'dark')
  const [teams, setTeams] = useState<Team[]>([])
  const [space, setSpace] = useState('')
  const version = useUpdates()
  const [create, setCreate] = useState(false)
  const [page, selectPage] = useState<Page>('work')
  const studio = useStudio(account, teams, version, page)
  const [thread, setThread] = useState('')
  function show(workspace: string | null, task: string) {
    selectPage('work')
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
      selectPage('work')
      setSpace(id)
      setNewName('')
      setModal(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <main className="planner daylist-shell">
      <header className="topbar">
        <div className="brand">
          <img width="34" height="34" src={mark} alt="" />
          <span>Daylist</span>
        </div>
        <div className="spaces">
          <select
            aria-label={word('Không gian làm việc', 'Workspace')}
            value={space}
            onFocus={() =>
              void api
                .teams()
                .then(setTeams)
                .catch((e) => setError(e.message))
            }
            onChange={(e) => {
              selectPage('work')
              setThread('')
              setSpace(e.target.value)
            }}
          >
            <option value="">{word('Cá nhân', 'Personal')}</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <button
            className="icon-btn"
            aria-label={word('Tạo nhóm', 'Create team')}
            title={word('Tạo nhóm', 'Create team')}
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
            aria-label={dark ? word('Chế độ sáng', 'Light mode') : word('Chế độ tối', 'Dark mode')}
            title={word('Đổi giao diện', 'Switch theme')}
            onClick={() => setDark(!dark)}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button
            className="secondary"
            onClick={() => setModal('settings')}
            aria-label={word('Tài khoản', 'Account')}
          >
            <UserRound />
            <span className="hidden max-w-32 truncate sm:block">{account.username}</span>
          </button>
          <button
            className="icon-btn"
            aria-label={word('Đăng xuất', 'Sign out')}
            title={word('Đăng xuất', 'Sign out')}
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
        <Modal name={word('Tạo nhóm', 'Create team')} close={() => setModal(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void createTeam()
            }}
          >
            <label>
              {word('Tên nhóm', 'Team name')}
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
            <button className="primary mt-4 w-full">{word('Tạo nhóm', 'Create team')}</button>
          </form>
        </Modal>
      )}
      {!modal && error && <p role="alert">{error}</p>}
      <Studio
        s={studio}
        add={
          team?.role === 'member'
            ? undefined
            : () => {
                setThread('')
                selectPage('work')
                setCreate(true)
              }
        }
        page={page}
        select={(p) => {
          setThread('')
          studio.report('')
          selectPage(p)
        }}
      />
      {page === 'work' && (
        <Space
          key={space}
          create={create}
          setCreate={setCreate}
          version={version}
          dark={dark}
          thread={thread}
          setThread={setThread}
          jump={show}
          team={team}
          account={account}
        />
      )}
    </main>
  )
}

function Space({
  create,
  setCreate,
  team,
  account,
  version,
  dark,
  thread,
  setThread,
  jump,
}: {
  create: boolean
  setCreate: (value: boolean) => void
  team?: Team
  account: Account
  version: number
  dark: boolean
  thread: string
  setThread: (id: string) => void
  jump: (workspace: string | null, task: string) => void
}) {
  const id = team?.id || ''
  const quickInput = useRef<HTMLInputElement>(null)
  const [moreViews, setMoreViews] = useState(false)
  const [view, setView] = useState<View>('list')
  useEffect(() => {
    if (create) {
      setView('list')
      setSelected(undefined)
      setDialog('editor')
      setCreate(false)
    }
  }, [create, setCreate])
  const [items, setItems] = useState<Todo[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [history, setHistory] = useState<Activity[]>([])
  const [title, setTitle] = useState('')
  const capture = parseGoal(title)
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
  const [refocus, setRefocus] = useState(false)
  useEffect(() => {
    if (!refocus || busy || !loaded) return
    if (document.activeElement === document.body) quickInput.current?.focus()
    setRefocus(false)
  }, [refocus, busy, loaded])
  const [writes, setWrites] = useState(0)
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
    if (!id) cacheList(account.id, data)
    setItems(data)
    setPeople(members)
    setHistory(events)
    setLoaded(true)
  }, [id, account.id])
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
      setWrites((count) => count + 1)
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
    if (selected)
      await write(
        () => tasks(id).update(selected.id, data),
        word('Đã lưu thay đổi.', 'Changes saved.'),
      )
    else {
      await write(() => tasks(id).create(data), word('Đã thêm việc.', 'Task added.'))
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
            ? word('Đã tạo kỳ tiếp theo.', 'Next occurrence created.')
            : word('Đã cập nhật trạng thái.', 'Status updated.'),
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
    ['all', word('Tất cả', 'All'), () => true],
    ['active', word('Chưa xong', 'Open'), (t) => !t.completed],
    ['done', word('Đã xong', 'Done'), (t) => t.completed],
    ['late', word('Quá hạn', 'Overdue'), late],
  ]
  const visible = group.filter(tabs.find((t) => t[0] === filter)![2])
  const done = items.filter((t) => t.completed).length
  const work = view === 'list' || view === 'board'
  const reading = items.find((t) => t.id === thread)
  const views = nav.filter(([k]) => (k !== 'members' || team) && (k !== 'trash' || manage))
  function changeView(k: View) {
    setMoreViews(false)
    setView(k)
    setFilter('all')
    void load()
  }
  const secondaryView = !['list', 'board', 'calendar'].includes(view)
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
              {word('Việc con ·', 'Steps ·')} {t.checklist.filter((s) => s.done).length}/
              {t.checklist.length} ·{' '}
              {Math.round((t.checklist.filter((s) => s.done).length * 100) / t.checklist.length)}%
            </small>
          )}
          <Details item={t} people={people} />
        </div>
        <div className="task-actions">
          <button
            className="icon-btn"
            aria-label={word('Trao đổi', 'Discuss') + ' ' + t.title}
            title={word('Mô tả và bình luận', 'Description and comments')}
            onClick={() => setThread(t.id)}
          >
            <MessageCircle />
          </button>
          <select
            aria-label={word('Trạng thái', 'Status') + ' ' + t.title}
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
              <button
                className="icon-btn"
                aria-label={word('Sửa', 'Edit')}
                title={word('Sửa', 'Edit')}
                onClick={() => open(t)}
              >
                <Pencil />
              </button>
              <button
                className="icon-btn"
                aria-label={word('Xóa', 'Delete')}
                title={word('Xóa', 'Delete')}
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
          <Modal name={word('Xóa công việc?', 'Delete task?')} close={() => setDialog(null)}>
            <p className="mb-4 break-words">{t.title}</p>
            <p className="mb-4 text-muted">
              {word(
                'Có thể khôi phục từ Thùng rác trong 30 ngày.',
                'You can restore this task from Trash within 30 days.',
              )}
            </p>
            <button
              disabled={busy}
              className="primary w-full bg-red-700"
              onClick={() => {
                setDialog(null)
                run(write(() => tasks(id).remove(t.id), word('Đã xóa việc.', 'Task deleted.')))
              }}
            >
              {word('Xóa việc', 'Delete task')}
            </button>
          </Modal>
        )}
      </li>
    )
  }
  return (
    <>
      <section className="cover">
        <div>
          <span>
            {team
              ? roles[role]
              : new Date().toLocaleDateString(englishLang ? 'en-US' : 'vi-VN', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                })}
          </span>
          <h1>{team?.name || word('Việc cần làm', 'My tasks')}</h1>
          <p>
            {done} / {items.length} {word('việc đã xong', 'tasks done')}
          </p>
          <progress
            aria-label={word('Tiến độ toàn bộ', 'Overall progress')}
            value={done}
            max={items.length || 1}
          />
        </div>
        <Garden user={account.id} dark={dark} version={version + writes} />
      </section>
      <nav className="view-nav" aria-label={word('Chế độ xem', 'Task views')}>
        {views.map(([k, label, Icon]) => (
          <button
            key={k}
            aria-pressed={view === k}
            className={['list', 'board', 'calendar'].includes(k) ? '' : 'view-extra'}
            onClick={() => changeView(k)}
          >
            <Icon />
            {label}
          </button>
        ))}
        <button
          className="view-more"
          aria-pressed={secondaryView}
          onClick={() => setMoreViews(true)}
          aria-label={word('Các chế độ xem khác', 'More views')}
        >
          <MoreHorizontal />
          {secondaryView ? nav.find(([k]) => k === view)?.[1] : word('Khác', 'More')}
        </button>
        <button
          className="ml-auto"
          title={word('Tải lại', 'Reload')}
          aria-label={word('Tải lại', 'Reload')}
          onClick={() => void load()}
        >
          <RefreshCw />
        </button>
      </nav>
      {moreViews && (
        <Modal name={word('Chế độ xem', 'Task views')} close={() => setMoreViews(false)}>
          <div className="phone-options">
            {views.map(([k, label, Icon]) => (
              <button key={k} aria-pressed={k === view} onClick={() => changeView(k)}>
                <Icon />
                {label}
              </button>
            ))}
            <button
              onClick={() => {
                setMoreViews(false)
                void load()
              }}
            >
              <RefreshCw />
              {word('Tải lại', 'Reload')}
            </button>
          </div>
        </Modal>
      )}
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
                    write(
                      () => {
                        const parsed = capture
                        return tasks(id).create(
                          parsed.due && parsed.title
                            ? { title: parsed.title, due_at: new Date(parsed.due).toISOString() }
                            : { title },
                        )
                      },
                      word('Đã thêm việc.', 'Task added.'),
                    ).then(() => {
                      setTitle('')
                      clear()
                      setRefocus(true)
                    }),
                  )
                else open()
              }}
            >
              <input
                ref={quickInput}
                disabled={!loaded || busy}
                maxLength={255}
                value={title}
                aria-label={word('Việc mới', 'New task')}
                placeholder={word('Thêm việc mới…', 'Add a task…')}
                onChange={(e) => setTitle(e.target.value)}
              />
              {!team && <DailyList reload={load} notify={setNotice} />}
              <button type="button" className="secondary" onClick={() => open()}>
                <SlidersHorizontal />
                {word('Chi tiết', 'Details')}
              </button>
              <button
                className="primary"
                disabled={busy || !loaded}
                aria-label={word('Thêm', 'Add')}
              >
                <Plus />
                <span className="hidden sm:inline">{word('Thêm', 'Add')}</span>
              </button>
            </form>
          )}
          {manage && title && capture.due && capture.title && (
            <p className="px-3 py-1 text-sm text-muted">
              {word('Hạn dự kiến', 'Detected deadline')} · {new Date(capture.due).toLocaleString()}
            </p>
          )}
          <div className="tools">
            <label className="search">
              <Search />
              <input
                type="search"
                value={query}
                placeholder={word('Tìm việc, thẻ…', 'Find a task or tag…')}
                aria-label={word('Tìm công việc', 'Find a task')}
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
              {word('Lọc', 'Filter')}
              {priority || category || owner ? ' •' : ''}
            </button>
          </div>
          {(query || priority || category || owner) && (
            <p className="result-count" role="status">
              {group.length} {word('việc khớp bộ lọc', 'matching tasks')} ·{' '}
              {word(
                'Tiến độ phía trên tính tất cả công việc.',
                'Progress above includes all tasks.',
              )}
            </p>
          )}
          {more && (
            <div className="flex flex-wrap items-center gap-3 pb-4">
              <select
                aria-label={word('Lọc ưu tiên', 'Filter by priority')}
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
              >
                <option value="">{word('Mọi ưu tiên', 'All priorities')}</option>
                {Object.entries(priorities).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                aria-label={word('Lọc danh mục', 'Filter by category')}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">{word('Mọi danh mục', 'All categories')}</option>
                {[...new Set(items.map((t) => t.category).filter(Boolean))].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              {team && (
                <select
                  aria-label={word('Lọc người nhận', 'Filter by assignee')}
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                >
                  <option value="">{word('Mọi thành viên', 'All members')}</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.username}
                    </option>
                  ))}
                </select>
              )}
              <button onClick={clear} className="secondary">
                {word('Đặt lại', 'Reset')}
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
                    {!cards.length && <p>{word('Kéo công việc vào đây', 'Drag a task here')}</p>}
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
                  ? word('Đang tải…', 'Loading…')
                  : items.length
                    ? word('Không có việc phù hợp', 'No matches')
                    : word('Chưa có việc nào', 'No tasks yet')}
              </h2>
              {items.length > 0 ? (
                <button onClick={clear} className="secondary">
                  {word('Xóa bộ lọc', 'Clear filters')}
                </button>
              ) : (
                <p className="text-sm text-muted">
                  {manage
                    ? word(
                        'Thêm việc đầu tiên để bắt đầu nhé.',
                        'Add your first task to get started.',
                      )
                    : word('Nhóm chưa có công việc.', 'No tasks in this team yet.')}
                </p>
              )}
            </div>
          )}
        </>
      )}
      {view === 'day' && <MyDay version={version} open={jump} />}
      {view === 'calendar' && (
        <Calendar
          personal={!team}
          items={items}
          manage={manage}
          open={setThread}
          reschedule={(t, due_at) =>
            run(
              write(
                () => tasks(id).update(t.id, { due_at }),
                word('Đã đổi hạn.', 'Deadline updated.'),
              ),
            )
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
          <h2>{word('Lịch sử hoạt động', 'Activity history')}</h2>
          {!history.length && (
            <p className="pt-3">{word('Chưa có hoạt động.', 'No activity yet.')}</p>
          )}
          {history.map((event) => (
            <div className="event" key={event.id}>
              <div>
                <strong>{event.actor}</strong> · {serverText(event.action)}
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
          <button onClick={() => setNotice('')} aria-label={word('Đóng', 'Close')}>
            <X />
          </button>
        </div>
      )}
    </>
  )
}
