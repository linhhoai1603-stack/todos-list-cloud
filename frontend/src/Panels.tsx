import { t as word, english as englishLang } from './locale'
import { Mfa } from './Mfa'
import { MailDelivery } from './MailDelivery'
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

export const roles = {
  admin: word('Quản trị viên', 'Admin'),
  manager: word('Quản lý', 'Manager'),
  member: word('Thành viên', 'Members'),
}
export const dateLabel = (s: string) =>
  new Date(s).toLocaleString(englishLang ? 'en-US' : 'vi-VN', {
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
        <span title={word('Lặp lại', 'Repeat')}>
          <Repeat2 />
        </span>
      )}
      {t.remind_minutes !== null && (
        <span title={word('Nhắc qua Telegram / Web Push', 'Telegram / Web Push reminder')}>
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
    [word('Tổng số', 'Total'), n],
    [word('Hoàn thành', 'Completed'), done],
    [word('Đang làm', 'In progress'), items.filter((t) => t.status === 'doing').length],
    [word('Quá hạn', 'Overdue'), items.filter(late).length],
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
        <h2>{word('Tiến độ', 'Progress')}</h2>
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
        <h2>{word('Ưu tiên chưa hoàn thành', 'Open tasks by priority')}</h2>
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
      <h2>{word('Thành viên nhóm', 'Team members')}</h2>
      <p className="my-3 text-sm leading-relaxed text-muted">
        {word(
          'Quản trị viên quản lý nhóm. Quản lý có thể thêm, sửa, xóa và phân công. Thành viên cập nhật trạng thái việc được giao.',
          'Admins manage the team. Managers create, edit, delete and assign tasks. Members update their assigned tasks.',
        )}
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
            placeholder={word('Tên đăng nhập', 'Username')}
            aria-label={word('Thành viên mới', 'New member')}
          />
          <button
            disabled={people.some((p) => p.username === name.trim().toLowerCase())}
            className="primary"
          >
            {word('Thêm', 'Add')}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {people.map((p) => (
        <div className="person" key={p.id}>
          <strong>{p.username}</strong>
          {admin && p.role !== 'admin' ? (
            <select
              aria-label={word('Vai trò', 'Role') + ' ' + p.username}
              value={p.role}
              onChange={(e) => {
                if (
                  e.target.value !== 'remove' ||
                  confirm(word('Xóa người này khỏi nhóm?', 'Remove this person from the team?'))
                )
                  void update(p.username, e.target.value as Role | 'remove')
              }}
            >
              <option value="member">{word('Thành viên', 'Members')}</option>
              <option value="manager">{word('Quản lý', 'Manager')}</option>
              <option value="remove">{word('Gỡ khỏi nhóm', 'Remove from team')}</option>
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
  const [mailSent, setMailSent] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    Promise.all([api.profile(), api.options()])
      .then(([p, o]) => {
        setProfile(p)
        setOptions(o)
      })
      .catch((e) => setError(e.message))
  }, [])
  useEffect(() => {
    if (!profile || profile.google) return
    let active = true
    const refresh = () => {
      void api
        .profile()
        .then((next) => {
          if (active && next.email !== profile.email) {
            setProfile(next)
            setMailSent(false)
            setError('')
          }
        })
        .catch((e) => {
          if (active) setError(e.message)
        })
    }
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel('daylist-profile') : null
    if (channel) channel.onmessage = refresh
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      window.removeEventListener('focus', refresh)
      channel?.close()
    }
  }, [profile])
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
    <Modal name={word('Tài khoản', 'Account')} close={close}>
      <p className="mb-4 break-all font-semibold">@{account.username}</p>
      {profile && options && (
        <fieldset disabled={busy} className="space-y-4 text-sm">
          {!profile.google && options.mfa && <Mfa initial={profile.mfa} />}
          {profile.google ? (
            <p>
              {word(
                'Đăng nhập bằng Google. Quản lý mật khẩu tại Google.',
                'Signed in via Google. Manage your password on Google.',
              )}
            </p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const email = new FormData(e.currentTarget).get('email')
                setMailSent(false)
                void perform(async () => {
                  await request('/profile/email', 'POST', { email })
                  setMailSent(true)
                })
              }}
            >
              <label>
                {word('Email khôi phục', 'Recovery email')}
                <input
                  type="email"
                  key={profile.email}
                  name="email"
                  onChange={() => setMailSent(false)}
                  className="field"
                  defaultValue={profile.email || ''}
                  required
                  placeholder="ban@example.com"
                />
              </label>
              {profile.email && (
                <p className="my-2 flex gap-1 text-pine">
                  <CheckCircle2 size={18} />
                  {word('Đã xác minh', 'Verified')} {profile.email}
                </p>
              )}
              <button disabled={!options.mail} className="primary mt-3">
                {word('Gửi thư xác minh', 'Send verification email')}
              </button>
              {mailSent && (
                <p role="status" className="mt-2">
                  {word(
                    'Đã gửi thư. Mở liên kết trong trình duyệt này khi vẫn đăng nhập. Liên kết dùng một lần trong 20 phút.',
                    'Sent. Open the link in this browser while signed in. The link works once within 20 minutes.',
                  )}
                </p>
              )}
              <MailDelivery options={options} />
            </form>
          )}
          <hr className="border-line" />
          <h2>{word('Nhắc việc qua Telegram', 'Telegram reminders')}</h2>
          {!options.telegram ? (
            <p className="text-muted">
              {word(
                'Chưa cấu hình bot. Đặt DAYLIST_BOT_TOKEN cho backend để kết nối.',
                'No bot configured. Set DAYLIST_BOT_TOKEN on the server.',
              )}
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
              {word('Ngắt kết nối Telegram', 'Disconnect Telegram')}
            </button>
          ) : url ? (
            <div className="grid gap-3">
              <a className="text-pine underline" href={url} target="_blank" rel="noreferrer">
                {word('Mở Telegram rồi nhấn Start', 'Open Telegram and tap Start')}
              </a>
              <button
                className="secondary"
                onClick={() =>
                  perform(async () => {
                    const p = await api.profile()
                    setProfile(p)
                    setText(
                      p.telegram
                        ? word('Đã kết nối.', 'Connected.')
                        : word(
                            'Chưa nhận xác nhận. Thử lại sau 15 giây.',
                            'Waiting for confirmation. Try again in 15 seconds.',
                          ),
                    )
                  })
                }
              >
                {word('Kiểm tra kết nối', 'Check connection')}
              </button>
            </div>
          ) : (
            <button
              className="secondary"
              onClick={() =>
                perform(async () => setUrl(await request<string>('/profile/telegram', 'POST')))
              }
            >
              {word('Kết nối Telegram', 'Connect Telegram')}
            </button>
          )}
          {text && <p role="status">{text}</p>}
        </fieldset>
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  )
}
