import { Mfa } from './Mfa'
import { useEffect, useState } from 'react'
import { BellRing, CheckCircle2, Clock3, Repeat2, UserRound } from 'lucide-react'
import {
  api,
  request,
  type Account,
  type Person,
  type Role,
  type Todo,
  type Profile,
  type Options,
} from './api'
import { stages, priorities, Modal } from './TaskEditor'

export const roles = { admin: 'Quản trị viên', manager: 'Quản lý', member: 'Thành viên' }
export const dateLabel = (s: string) =>
  new Date(s).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
export const late = (t: Todo) =>
  Boolean(t.due_at && !t.completed && Date.parse(t.due_at) < Date.now())

export function Details({ item: t, people }: { item: Todo; people: Person[] }) {
  const owner = people.find((p) => p.id === t.assignee)
  return (
    <div className="metadata">
      <span className={'flag ' + t.priority}>{priorities[t.priority]}</span>
      {t.due_at && (
        <span className={late(t) ? 'overdue' : ''}>
          <Clock3 />
          {dateLabel(t.due_at)}
        </span>
      )}
      {t.recurrence !== 'none' && (
        <span title="Lặp lại">
          <Repeat2 />
        </span>
      )}
      {t.remind_minutes !== null && (
        <span title="Nhắc qua Telegram">
          <BellRing />
        </span>
      )}
      {owner && (
        <span>
          <UserRound />
          {owner.username}
        </span>
      )}
      {t.category && <span className="label">{t.category}</span>}
      {t.tags.map((tag) => (
        <span key={tag}>#{tag}</span>
      ))}
    </div>
  )
}
export function Dashboard({ items }: { items: Todo[] }) {
  const n = items.length
  const done = items.filter((t) => t.completed).length
  const p = n ? Math.round((done / n) * 100) : 0
  const blocks = [
    ['Tổng số', n],
    ['Hoàn thành', done],
    ['Đang làm', items.filter((t) => t.status === 'doing').length],
    ['Quá hạn', items.filter(late).length],
  ]
  return (
    <div className="stats">
      {blocks.map(([label, value]) => (
        <div className="panel" key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
      <section className="panel">
        <h2>Tiến độ</h2>
        <div
          className="ring"
          style={{ background: 'conic-gradient(#22866c ' + p + '%,var(--color-line) 0)' }}
        >
          <b>{p}%</b>
        </div>
        {Object.entries(stages).map(([key, name]) => (
          <p key={key}>
            {name}
            <b>{items.filter((t) => t.status === key).length}</b>
          </p>
        ))}
      </section>
      <section className="panel">
        <h2>Ưu tiên chưa hoàn thành</h2>
        {Object.entries(priorities)
          .reverse()
          .map(([key, name]) => {
            const count = items.filter((t) => !t.completed && t.priority === key).length
            return (
              <div key={key}>
                <p>
                  {name}
                  <b>{count}</b>
                </p>
                <progress max={n - done || 1} value={count} />
              </div>
            )
          })}
      </section>
    </div>
  )
}

export function Members({
  id,
  people,
  admin,
  reload,
}: {
  id: string
  people: Person[]
  admin: boolean
  reload: () => Promise<void>
}) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  async function update(username: string, role: Role | 'remove') {
    setError('')
    try {
      await request('/workspaces/' + id + '/members', 'POST', { username, role })
      await reload()
      setName('')
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <section className="panel p-5">
      <h2>Thành viên nhóm</h2>
      <p className="my-3 text-sm leading-relaxed text-muted">
        Quản trị viên quản lý nhóm. Quản lý có thể thêm, sửa, xóa và phân công. Thành viên cập nhật
        trạng thái việc được giao.
      </p>
      {admin && (
        <form
          className="mb-4 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void update(name, 'member')
          }}
        >
          <input
            className="field min-w-0 flex-1"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tên đăng nhập"
            aria-label="Thành viên mới"
          />
          <button
            disabled={people.some((p) => p.username === name.trim().toLowerCase())}
            className="primary"
          >
            Thêm
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {people.map((p) => (
        <div className="person" key={p.id}>
          <strong>{p.username}</strong>
          {admin && p.role !== 'admin' ? (
            <select
              aria-label={'Vai trò ' + p.username}
              value={p.role}
              onChange={(e) => {
                if (e.target.value !== 'remove' || confirm('Xóa người này khỏi nhóm?'))
                  void update(p.username, e.target.value as Role | 'remove')
              }}
            >
              <option value="member">Thành viên</option>
              <option value="manager">Quản lý</option>
              <option value="remove">Gỡ khỏi nhóm</option>
            </select>
          ) : (
            roles[p.role]
          )}
        </div>
      ))}
    </section>
  )
}

export function Settings({ account, close }: { account: Account; close: () => void }) {
  const [profile, setProfile] = useState<Profile>()
  const [options, setOptions] = useState<Options>()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    Promise.all([api.profile(), api.options()])
      .then(([p, o]) => {
        setProfile(p)
        setOptions(o)
      })
      .catch((e) => setError(e.message))
  }, [])
  async function perform(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setText('')
    try {
      await action()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal name="Tài khoản" close={close}>
      <p className="mb-4 break-all font-semibold">@{account.username}</p>
      {profile && options && (
        <fieldset disabled={busy} className="space-y-4 text-sm">
          {!profile.google && options.mfa && <Mfa initial={profile.mfa} />}
          {profile.google ? (
            <p>Đăng nhập bằng Google. Quản lý mật khẩu tại Google.</p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const email = new FormData(e.currentTarget).get('email')
                void perform(async () => {
                  await request('/profile/email', 'POST', { email })
                  setText('Đã gửi thư. Hãy mở liên kết trong thư để xác nhận.')
                })
              }}
            >
              <label>
                Email khôi phục
                <input
                  type="email"
                  name="email"
                  className="field"
                  defaultValue={profile.email || ''}
                  required
                  placeholder="ban@example.com"
                />
              </label>
              {profile.email && (
                <p className="my-2 flex gap-1 text-pine">
                  <CheckCircle2 size={18} />
                  Đã xác minh {profile.email}
                </p>
              )}
              <button disabled={!options.mail} className="primary mt-3">
                Gửi thư xác minh
              </button>
            </form>
          )}
          <hr className="border-line" />
          <h2>Nhắc việc qua Telegram</h2>
          {!options.telegram ? (
            <p className="text-muted">
              Chưa cấu hình bot. Đặt DAYLIST_BOT_TOKEN cho backend để kết nối.
            </p>
          ) : profile.telegram ? (
            <button
              className="secondary"
              onClick={() =>
                perform(async () => {
                  await request('/profile/telegram', 'DELETE')
                  setProfile(await api.profile())
                  setUrl('')
                })
              }
            >
              Ngắt kết nối Telegram
            </button>
          ) : url ? (
            <div className="grid gap-3">
              <a className="text-pine underline" href={url} target="_blank" rel="noreferrer">
                Mở Telegram rồi nhấn Start
              </a>
              <button
                className="secondary"
                onClick={() =>
                  perform(async () => {
                    const p = await api.profile()
                    setProfile(p)
                    setText(p.telegram ? 'Đã kết nối.' : 'Chưa nhận xác nhận. Thử lại sau 15 giây.')
                  })
                }
              >
                Kiểm tra kết nối
              </button>
            </div>
          ) : (
            <button
              className="secondary"
              onClick={() =>
                perform(async () => setUrl(await request<string>('/profile/telegram', 'POST')))
              }
            >
              Kết nối Telegram
            </button>
          )}
          {text && <p role="status">{text}</p>}
        </fieldset>
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  )
}
