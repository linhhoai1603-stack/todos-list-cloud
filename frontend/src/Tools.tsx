import { useState, useEffect } from 'react'
import { Bell, CalendarDays, Globe, Smartphone, Download } from 'lucide-react'
import { request, tasks, type Todo } from './api'
import { OfflineSettings } from './Offline'
import { t, english, switchLanguage } from './locale'
import type { Ready } from './studio'

type GoogleOAuth = {
  accounts: {
    oauth2: {
      initTokenClient: (cfg: {
        client_id: string
        scope: string
        callback: (reply: { access_token?: string }) => void
        error_callback: () => void
      }) => { requestAccessToken: () => void }
    }
  }
}
type GoogleWindow = Window & { google?: GoogleOAuth }
function calendarSDK() {
  return new Promise<void>((resolve, reject) => {
    if ((window as GoogleWindow).google?.accounts) {
      resolve()
      return
    }
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.onload = () => resolve()
    script.onerror = reject
    document.head.append(script)
  })
}
function authorize(client_id: string) {
  return new Promise<string>((resolve, reject) => {
    const google = (window as GoogleWindow).google
    if (!google) {
      reject()
      return
    }
    google.accounts.oauth2
      .initTokenClient({
        client_id,
        scope: 'https://www.googleapis.com/auth/calendar.events.owned',
        callback: (r) => (r.access_token ? resolve(r.access_token) : reject()),
        error_callback: () => reject(),
      })
      .requestAccessToken()
  })
}

function calendarItem(task: Todo) {
  const start = new Date(task.due_at!)
  return {
    id: 'da' + task.id.replaceAll('-', ''),
    summary: task.title,
    start: { dateTime: start.toISOString() },
    end: { dateTime: new Date(+start + 30 * 60000).toISOString() },
  }
}
async function sync(token: string, task: Todo, direction: 'in' | 'out') {
  const event = calendarItem(task)
  const root = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
  const uri = root + '/' + event.id
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
  const existing = await fetch(uri, { headers, redirect: 'error' })
  if (direction === 'in') {
    if (!existing.ok) throw new Error()
    const data = await existing.json()
    if (!data.start?.dateTime || !data.summary || data.status === 'cancelled') throw new Error()
    if (
      confirm(
        t(
          'Thay tên và hạn của việc này bằng sự kiện Google?',
          'Replace the task title and deadline with this Google event?',
        ) +
          '\n' +
          data.summary +
          ' · ' +
          new Date(data.start.dateTime).toLocaleString(),
      )
    ) {
      await tasks('').update(task.id, {
        title: data.summary,
        due_at: new Date(data.start.dateTime).toISOString(),
      })
      return true
    }
    return false
  }
  if (!existing.ok && existing.status !== 404) throw new Error()
  const { id, ...fields } = event
  const res = await fetch(existing.ok ? uri : root, {
    method: existing.ok ? 'PATCH' : 'POST',
    headers,
    redirect: 'error',
    body: JSON.stringify(existing.ok ? fields : { ...fields, id }),
  })
  if (!res.ok) throw new Error()
  return true
}

function calendarFile(task: Todo) {
  const { id, summary, start, end } = calendarItem(task)
  const stamp = (s: string) => s.replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const safe = summary.replace(/([\\,;])/g, '\\$1').replace(/\r?\n|\r/g, '\\n')
  const text = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Daylist//Planner//EN',
    'BEGIN:VEVENT',
    'UID:' + id + '@daylist.local',
    'DTSTAMP:' + stamp(new Date().toISOString()),
    'DTSTART:' + stamp(start.dateTime),
    'DTEND:' + stamp(end.dateTime),
    'SUMMARY:' + safe,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }))
  a.download = 'daylist.ics'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}

function CalendarSync({ s }: { s: Ready }) {
  const [id, select] = useState('')
  const [ready, loaded] = useState(false)
  const [busy, wait] = useState(false)
  const client = s.options?.calendar
  const list = s.todos.filter((v) => !!v.due_at && !v.completed)
  const task = list.find((v) => v.id === id) || list[0]
  async function run(direction: 'in' | 'out') {
    if (!client || !task) return
    wait(true)
    s.report('')
    try {
      if (!ready) {
        await calendarSDK()
        loaded(true)
        return
      }
      const token = await authorize(client)
      if (await sync(token, task, direction)) {
        s.say(t('Đã đồng bộ sự kiện.', 'Event synced.'))
        s.reload()
      }
    } catch {
      s.report(
        t(
          'Chưa đồng bộ. Kiểm tra quyền Google hoặc gửi việc lên lịch trước khi lấy lại.',
          'Sync failed. Check permissions or send the task to Calendar before pulling changes.',
        ),
      )
    } finally {
      wait(false)
    }
  }
  return (
    <section className="studio-card">
      <h2>
        <CalendarDays />
        Google Calendar
      </h2>
      <p>
        {t(
          'Chọn một việc cá nhân có hạn. Mỗi sự kiện dài 30 phút. Bạn có thể tải lịch .ics mà không kết nối Google.',
          'Select one personal task with a deadline. Each event lasts 30 minutes. Download .ics without connecting Google.',
        )}
      </p>
      {task ? (
        <>
          <select
            aria-label={t('Việc đồng bộ', 'Task to sync')}
            value={task.id}
            onChange={(e) => select(e.target.value)}
          >
            {list.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>
          <button className="secondary mt-3" onClick={() => calendarFile(task)}>
            <Download />
            {t('Tải lịch', 'Download')} .ics
          </button>
        </>
      ) : (
        <p>{t('Đặt hạn cho một việc để bắt đầu.', 'Set a deadline first.')}</p>
      )}
      {!client ? (
        <p>{t('Kết nối Google đang tắt.', 'Google connection is off.')}</p>
      ) : (
        task && (
          <>
            <p>
              {t(
                'Chỉ đồng bộ việc đã chọn với lịch chính khi bạn nhấn nút. Mã truy cập chỉ dùng trong lần đồng bộ này.',
                'Only the selected item syncs with the primary calendar on request. The token is used for this operation only.',
              )}
            </p>
            <div className="studio-actions">
              <button disabled={busy} className="secondary" onClick={() => void run('out')}>
                {!ready
                  ? t('Nạp Google Calendar', 'Load Google Calendar')
                  : t('Gửi lên Google', 'Send to Google')}
              </button>
              {ready && (
                <button disabled={busy} className="secondary" onClick={() => void run('in')}>
                  {t('Lấy thay đổi từ Google', 'Pull Google changes')}
                </button>
              )}
            </div>
          </>
        )
      )}
    </section>
  )
}

type InstallPrompt = Event & { prompt: () => Promise<void> }
let install: InstallPrompt | undefined
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  install = e as InstallPrompt
})
export function Tools({ s }: { s: Ready }) {
  const [enabled, set] = useState(false)
  const [busy, wait] = useState(false)
  const support = 'serviceWorker' in navigator && 'PushManager' in window
  useEffect(() => {
    if (support && s.options?.push)
      void navigator.serviceWorker
        .getRegistration()
        .then((reg) => reg?.pushManager.getSubscription())
        .then((sub) => set(!!sub))
        .catch(() => set(false))
  }, [support, s.options?.push])
  async function change() {
    const key = s.options?.push
    if (!key || !support) return
    wait(true)
    try {
      if (!enabled && (await Notification.requestPermission()) !== 'granted') throw new Error()
      const reg = await navigator.serviceWorker.getRegistration()
      if (!reg) throw new Error()
      const current = await reg.pushManager.getSubscription()
      if (enabled) {
        if (current) {
          await request('/push', 'POST', { endpoint: current.endpoint, enabled: false })
          await current.unsubscribe()
        }
      } else {
        const sub =
          current ||
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }))
        await request('/push', 'POST', { endpoint: sub.endpoint, enabled: true })
      }
      set(!enabled)
      s.say(t('Đã cập nhật thông báo.', 'Push preference saved.'))
    } catch {
      s.report(
        t(
          'Kiểm tra quyền thông báo và cấu hình Web Push.',
          'Check notification permissions and Web Push configuration.',
        ),
      )
    } finally {
      wait(false)
    }
  }
  return (
    <div className="studio-grid">
      <div className="studio-stack">
        <section className="studio-card">
          <h2>
            <Smartphone />
            {t('Ứng dụng và dữ liệu', 'App and data')}
          </h2>
          <OfflineSettings account={s.user} todos={s.todos} />
          <button
            className="secondary mt-4"
            onClick={() => {
              if (install) {
                void install.prompt()
                install = undefined
              } else
                s.say(
                  t(
                    'Mở menu trình duyệt và chọn “Cài đặt” hoặc “Thêm vào màn hình chính”.',
                    'Use the browser menu to install or add to the Home Screen.',
                  ),
                )
            }}
          >
            <Download />
            {t('Cài Daylist', 'Install Daylist')}
          </button>
        </section>
        <section className="studio-card">
          <h2>
            <Bell />
            Web Push
          </h2>
          <p>
            {!s.options?.push
              ? t(
                  'Thông báo trên trình duyệt hiện chưa khả dụng.',
                  'Browser notifications are currently unavailable.',
                )
              : t(
                  'Bật để nhận thông báo chung trên trình duyệt này khi đến thời điểm nhắc việc.',
                  'Enable generic reminders on this browser at the scheduled reminder time.',
                )}
          </p>
          <button
            disabled={!s.options?.push || busy || !support}
            className="secondary mt-4"
            onClick={() => void change()}
          >
            {enabled
              ? t('Tắt thông báo', 'Disable reminders')
              : t('Bật thông báo', 'Enable reminders')}
          </button>
        </section>
      </div>
      <div className="studio-stack">
        <section className="studio-card">
          <h2>
            <Globe />
            {t('Ngôn ngữ', 'Language')}
          </h2>
          <button className="secondary" onClick={switchLanguage}>
            {english ? 'Tiếng Việt' : 'English'}
          </button>
        </section>
        <CalendarSync s={s} />
      </div>
    </div>
  )
}
