import { useEffect, useState } from 'react'
import { CloudOff, Plus, Trash2 } from 'lucide-react'
import { request, type Account, type Todo } from './api'
import { t } from './locale'

const ownerKey = 'daylist.offline.owner'
const enabled = (id: string) => 'daylist.offline.enable.' + id
const cache = (id: string) => 'daylist.offline.list.' + id
const outbox = (id: string) => 'daylist.offline.pending.' + id
type Draft = { receipt: string; title: string; owner: string }
const draftKey = (item: Draft) => outbox(item.owner) + '.' + item.receipt
// Older installations stored a single array. Keep those drafts until acknowledged.
function legacy(id: string): Draft[] {
  return JSON.parse(localStorage.getItem(outbox(id)) || '[]')
}
function drafts(id: string): Draft[] {
  const prefix = outbox(id) + '.'
  const items = legacy(id)
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(prefix)) continue
    const raw = localStorage.getItem(key)
    if (raw) items.push(JSON.parse(raw))
  }
  return items
}
function removeDraft(item: Draft) {
  const key = draftKey(item)
  if (localStorage.getItem(key)) {
    localStorage.removeItem(key)
  } else {
    const rest = legacy(item.owner).filter((d) => d.receipt !== item.receipt)
    if (rest.length) localStorage.setItem(outbox(item.owner), JSON.stringify(rest))
    else localStorage.removeItem(outbox(item.owner))
  }
}
export function forgetOwner() {
  const id = localStorage.getItem(ownerKey)
  if (id) localStorage.removeItem(cache(id))
  localStorage.removeItem(ownerKey)
}
export function remember(account: Account | null) {
  if (localStorage.getItem(ownerKey) !== account?.id) forgetOwner()
  if (account && localStorage.getItem(enabled(account.id)))
    localStorage.setItem(ownerKey, account.id)
}
export function cacheList(id: string, todos: Todo[]) {
  if (localStorage.getItem(ownerKey) === id) {
    try {
      localStorage.setItem(
        cache(id),
        JSON.stringify(
          todos
            .filter((v) => !v.completed)
            .slice(0, 200)
            .map((v) => v.title),
        ),
      )
    } catch {
      localStorage.removeItem(cache(id))
    }
  }
}
export function OfflineSettings({ account, todos }: { account: Account; todos: Todo[] }) {
  const [on, set] = useState(() => localStorage.getItem(ownerKey) === account.id)
  return (
    <>
      <label className="choice">
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => {
            if (e.target.checked) {
              localStorage.setItem(enabled(account.id), '1')
              remember(account)
              cacheList(account.id, todos)
            } else {
              localStorage.removeItem(enabled(account.id))
              forgetOwner()
            }
            set(e.target.checked)
          }}
        />
        {t('Cho phép làm việc ngoại tuyến', 'Enable offline tasks')}
      </label>
      <p>
        {t(
          'Chỉ bật trên máy riêng. Tối đa 200 tiêu đề việc cá nhân đang mở và bản nháp được lưu trên trình duyệt. Đăng xuất xóa danh sách đã tải. Bản nháp chờ đúng tài khoản đăng nhập để đồng bộ.',
          'Use on a private device. The browser stores up to 200 active personal titles and drafts. Signing out clears the snapshot. Drafts wait for the same account to return.',
        )}
      </p>
    </>
  )
}
export function useOffline(account: Account | null | undefined) {
  const [offline, set] = useState(!navigator.onLine)
  const [pending, alert] = useState(false)
  const [rev, retry] = useState(0)
  useEffect(() => {
    const lost = () => set(true)
    const back = () => {
      set(false)
      retry((v) => v + 1)
    }
    window.addEventListener('offline', lost)
    window.addEventListener('online', back)
    return () => {
      window.removeEventListener('offline', lost)
      window.removeEventListener('online', back)
    }
  }, [])
  useEffect(() => {
    if (offline || !account) return
    const id = account.id
    let active = true
    async function flush() {
      const items = drafts(id)
      for (const item of items) {
        if (!active) return
        await request('/offline', 'POST', item)
        removeDraft(item)
      }
      if (active) {
        alert(false)
        if (items.length) window.dispatchEvent(new Event('focus'))
      }
    }
    void flush().catch(() => {
      if (active) alert(true)
    })
    return () => {
      active = false
    }
  }, [offline, account, rev])
  return { offline, pending, retry: () => retry((v) => v + 1) }
}

export function Offline() {
  const [id, setOwner] = useState(() => localStorage.getItem(ownerKey) || '')
  const [queue, update] = useState(() => (id ? drafts(id) : []))
  const titles: string[] = id ? JSON.parse(localStorage.getItem(cache(id)) || '[]') : []
  const [title, edit] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    function sync() {
      const current = localStorage.getItem(ownerKey) || ''
      if (current !== id) {
        edit('')
        setOwner(current)
      }
      update(current ? drafts(current) : [])
    }
    window.addEventListener('storage', sync)
    window.addEventListener('focus', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('focus', sync)
    }
  }, [id])
  return (
    <main className="planner">
      <section className="studio-card">
        <h2>
          <CloudOff />
          Daylist · {t('Ngoại tuyến', 'Offline')}
        </h2>
        {!id ? (
          <p>
            {t(
              'Kết nối lại rồi bật chế độ ngoại tuyến trong Tiện ích trên thiết bị riêng.',
              'Reconnect and enable offline tasks in Tools on a private device.',
            )}
          </p>
        ) : (
          <>
            <p>
              {t(
                'Việc mới sẽ được đồng bộ vào tài khoản này khi có mạng.',
                'New tasks sync to this account when you reconnect.',
              )}
            </p>
            <form
              className="studio-actions"
              onSubmit={(e) => {
                e.preventDefault()
                if (!title.trim()) return
                try {
                  // A separate key per receipt prevents two tabs overwriting each other.
                  const item = { owner: id, receipt: crypto.randomUUID(), title: title.trim() }
                  localStorage.setItem(draftKey(item), JSON.stringify(item))
                  update(drafts(id))
                  setError('')
                  edit('')
                } catch {
                  setError(
                    t(
                      'Không lưu được bản nháp. Kiểm tra bộ nhớ trình duyệt.',
                      'Could not save the draft. Check browser storage.',
                    ),
                  )
                }
              }}
            >
              <input
                required
                maxLength={255}
                aria-label={t('Việc mới ngoại tuyến', 'New offline task')}
                className="field"
                value={title}
                onChange={(e) => edit(e.target.value)}
              />
              <button className="primary">
                <Plus />
                {t('Lưu nháp', 'Save draft')}
              </button>
            </form>
            {error && <p role="alert">{error}</p>}
            <h3>
              {t('Chờ đồng bộ', 'Pending')} · {queue.length}
            </h3>
            {queue.map((d) => (
              <div className="studio-row" key={d.receipt}>
                <b>{d.title}</b>
                <button
                  className="icon-btn"
                  aria-label={t('Bỏ bản nháp', 'Remove draft')}
                  onClick={() => {
                    removeDraft(d)
                    update(drafts(id))
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            <h3>{t('Việc cá nhân đã lưu', 'Saved personal tasks')}</h3>
            {titles.map((v, i) => (
              <p className="pick-line" key={i}>
                {v}
              </p>
            ))}
          </>
        )}
        <button className="secondary mt-4" onClick={() => location.reload()}>
          {t('Kết nối lại', 'Reconnect')}
        </button>
      </section>
    </main>
  )
}
