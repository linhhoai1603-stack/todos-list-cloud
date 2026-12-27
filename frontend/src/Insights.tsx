import { useState, useRef, useLayoutEffect } from 'react'
import { Archive, Check, Download, Plus, Share2 } from 'lucide-react'
import { badges } from './Home'
import { dateKey, days, type Ready } from './studio'
import { t, locale } from './locale'
import { Meadow } from './GardenArt'
import { level } from './postcard'

function daily(s: Ready) {
  const counts = new Map<string, number>()
  function add(day: string) {
    counts.set(day, (counts.get(day) || 0) + 1)
  }
  for (const habit of s.info.habits) for (const d of habit.checks) add(d)
  for (const date of s.info.flowers) add(dateKey(new Date(date)))
  for (const f of s.info.forest) add(dateKey(new Date(f.at)))
  return counts
}
function Heatmap({ s }: { s: Ready }) {
  const data = daily(s)
  const [selected, pick] = useState(dateKey(new Date()))
  const dates = days(26 * 7)
  const grid = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = grid.current!
    box.scrollLeft = box.scrollWidth
  }, [])
  const current = dates.findIndex((d) => dateKey(d) === selected)
  const active = current < 0 ? dates.length - 1 : current
  return (
    <section className="studio-card">
      <div className="studio-row">
        <h2>{t('Nhịp hoạt động', 'Activity')}</h2>
        <small>26 {t('tuần', 'weeks')}</small>
      </div>
      <div
        className="heat-grid"
        ref={grid}
        role="group"
        aria-label={t('Chọn ngày bằng phím mũi tên', 'Choose a date with arrow keys')}
      >
        {dates.map((day, i) => {
          const key = dateKey(day),
            n = data.get(key) || 0,
            label = day.toLocaleDateString(locale) + ' · ' + n
          return (
            <button
              key={key}
              aria-label={label}
              aria-pressed={i === active}
              tabIndex={i === active ? 0 : -1}
              onKeyDown={(e) => {
                const moves: Record<string, number> = {
                  ArrowLeft: i - 7,
                  ArrowRight: i + 7,
                  ArrowUp: i - 1,
                  ArrowDown: i + 1,
                  Home: 0,
                  End: dates.length - 1,
                }
                if (!Object.hasOwn(moves, e.key)) return
                e.preventDefault()
                const next = Math.max(0, Math.min(dates.length - 1, moves[e.key]))
                pick(dateKey(dates[next]))
                grid.current?.querySelectorAll('button')[next].focus()
              }}
              title={label}
              data-score={Math.min(n, 4)}
              onClick={() => pick(key)}
            />
          )
        })}
      </div>
      <div className="studio-row">
        <b>
          {dates[active].toLocaleDateString(locale)} · {data.get(dateKey(dates[active])) || 0}{' '}
          {t('lượt', 'actions')}
        </b>
        <div className="heat-guide">
          {[0, 1, 2, 3, 4].map((n) => (
            <i key={n} data-score={n} />
          ))}
        </div>
      </div>
      <p>
        {t(
          'Mỗi lần hoàn thành việc, thói quen hoặc phiên tập trung được tính một lượt.',
          'Each task completion, check-in and full focus session counts once.',
        )}
      </p>
    </section>
  )
}

export function Habits({ s }: { s: Ready }) {
  const [title, edit] = useState('')
  const week = days(7)
  const habits = s.info.habits.filter((h) => !h.archived)
  const archived = s.info.habits.filter((h) => h.archived)
  return (
    <div className="studio-stack">
      <section className="studio-card">
        <div className="studio-row">
          <h2>{t('Thói quen mỗi ngày', 'Daily habits')}</h2>
          <span>
            {habits.filter((h) => h.checks.includes(dateKey(new Date()))).length}/{habits.length}{' '}
            {t('hôm nay', 'today')}
          </span>
        </div>
        <form
          className="studio-actions"
          onSubmit={async (e) => {
            e.preventDefault()
            if (await s.act({ action: 'add_habit', title })) edit('')
          }}
        >
          <input
            className="field"
            required
            maxLength={64}
            aria-label={t('Thói quen mới', 'New habit')}
            placeholder={t('Ví dụ: Đọc 10 trang sách', 'Read ten pages')}
            value={title}
            onChange={(e) => edit(e.target.value)}
          />
          <button className="primary" disabled={s.busy || !title.trim()}>
            <Plus />
            {t('Thêm thói quen', 'Add habit')}
          </button>
        </form>
        {!habits.length && (
          <div className="studio-actions">
            {[t('Đọc sách', 'Read'), t('Đi bộ', 'Walk'), t('Viết nhật ký', 'Journal')].map((v) => (
              <button className="secondary" key={v} onClick={() => edit(v)}>
                {v}
              </button>
            ))}
          </div>
        )}
        {habits.map((h) => (
          <div className="habit-row" key={h.id}>
            <div className="studio-row">
              <strong>{h.title}</strong>
              <button
                className="icon-btn"
                aria-label={t('Lưu trữ ', 'Archive ') + h.title}
                onClick={() => void s.act({ action: 'archive', id: h.id, archived: true })}
              >
                <Archive />
              </button>
            </div>
            <div className="habit-week">
              {week.map((d) => {
                const key = dateKey(d),
                  done = h.checks.includes(key)
                return (
                  <button
                    key={key}
                    aria-pressed={done}
                    disabled={s.busy}
                    aria-label={h.title + ' ' + key}
                    onClick={() =>
                      void s.act({
                        action: 'check',
                        id: h.id,
                        day: key,
                        done: !done,
                        offset: -new Date().getTimezoneOffset(),
                      })
                    }
                  >
                    <small>{d.toLocaleDateString(locale, { weekday: 'short' })}</small>
                    <b>{done ? <Check /> : d.getDate()}</b>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
        {archived.length > 0 && (
          <details>
            <summary>
              {t('Đã lưu trữ', 'Archived')} ({archived.length})
            </summary>
            {archived.map((h) => (
              <div key={h.id} className="studio-row">
                <span>{h.title}</span>
                <button
                  className="secondary"
                  disabled={s.busy}
                  onClick={() => void s.act({ action: 'archive', id: h.id, archived: false })}
                >
                  {t('Khôi phục', 'Restore')}
                </button>
              </div>
            ))}
          </details>
        )}
      </section>
      <Heatmap s={s} />
    </div>
  )
}

export function Wrapped({ s }: { s: Ready }) {
  const [range, pick] = useState(7)
  const today = new Date()
  const dateList = days(range || today.getDate(), today)
  const keys = new Set(dateList.map(dateKey))
  const inside = (d: string) => keys.has(dateKey(new Date(d)))
  const tasks = s.info.flowers.filter(inside)
  const forest = s.info.forest.filter((f) => inside(f.at))
  const minutes = forest.reduce((sum, f) => sum + f.minutes, 0)
  const checks = s.info.habits.flatMap((h) => h.checks.filter((d) => keys.has(d))).length
  const active = daily(s)
  const daysWorked = dateList.filter((d) => active.has(dateKey(d))).length
  const dates = dateList[0].toLocaleDateString(locale) + ' – ' + today.toLocaleDateString(locale)
  const summary = [
    [tasks.length, t('việc đã xong', 'tasks done')],
    [minutes, t('phút tập trung', 'focus minutes')],
    [forest.length, t('cây mới', 'new trees')],
    [checks, t('lượt thói quen', 'habit checks')],
  ] as const
  const hours = Array.from(
    { length: 24 },
    (_, h) => tasks.filter((date) => new Date(date).getHours() === h).length,
  )
  const peak = hours.indexOf(Math.max(...hours))
  async function share(native: boolean) {
    try {
      const svg = document.querySelector('.wrapped svg.meadow')?.cloneNode(true) as SVGSVGElement
      svg.setAttribute('width', '1080')
      svg.setAttribute('height', '446')
      const img = new Image()
      img.src =
        'data:image/svg+xml;charset=utf-8,' +
        encodeURIComponent(new XMLSerializer().serializeToString(svg))
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = 1080
      canvas.height = 1080
      const p = canvas.getContext('2d')!
      p.fillStyle = '#f8f7ed'
      p.fillRect(0, 0, 1080, 1080)
      p.drawImage(img, 0, 0, 1080, 446)
      p.fillStyle = '#174738'
      p.font = 'bold 60px "Be Vietnam Pro", sans-serif'
      p.fillText('Daylist Wrapped', 65, 544)
      p.font = '32px "Be Vietnam Pro", sans-serif'
      p.fillText(dates, 65, 602)
      summary.forEach(([n, label], i) => {
        const x = 65 + (i % 2) * 510,
          y = 735 + Math.floor(i / 2) * 178
        p.font = 'bold 78px "Be Vietnam Pro", sans-serif'
        p.fillStyle = '#13765b'
        p.fillText(String(n), x, y)
        p.font = '36px "Be Vietnam Pro", sans-serif'
        p.fillStyle = '#224d47'
        p.fillText(label, x, y + 54)
      })
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve))
      if (!blob) throw new Error()
      const file = new File([blob], 'daylist-wrapped.png', { type: 'image/png' })
      if (native && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Daylist Wrapped' })
        return
      }
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = file.name
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 15000)
    } catch (e) {
      if ((e as Error).name !== 'AbortError')
        s.report(t('Không thể tạo ảnh.', 'Image export failed.'))
    }
  }
  return (
    <div className="studio-grid">
      <section className="studio-card wrapped">
        <div className="studio-row">
          <h2>Daylist Wrapped</h2>
          <select
            aria-label={t('Kỳ báo cáo', 'Period')}
            value={range}
            onChange={(e) => pick(+e.target.value)}
          >
            <option value={7}>{t('7 ngày', '7 days')}</option>
            <option value={0}>{t('Tháng này', 'This month')}</option>
          </select>
        </div>
        <Meadow {...s.pet} dark={false} />
        <p>{dates}</p>
        <div className="summary-tiles">
          {summary.map(([n, label]) => (
            <div key={label}>
              <strong>{n}</strong>
              {label}
            </div>
          ))}
        </div>
        <div className="studio-actions">
          <button className="primary" onClick={() => void share(false)}>
            <Download />
            {t('Tải tổng kết', 'Download recap')}
          </button>
          {typeof navigator.share === 'function' && (
            <button className="secondary" onClick={() => void share(true)}>
              <Share2 />
              {t('Chia sẻ', 'Share')}
            </button>
          )}
        </div>
        <p>
          {t(
            'Ảnh chỉ chứa hình thú cưng, thời gian và bốn số liệu.',
            'Only pet artwork, dates and four totals are shown in the image.',
          )}
        </p>
      </section>
      <div className="studio-stack">
        <Heatmap s={s} />
        <section className="studio-card">
          <h2>{t('Góc nhìn cá nhân', 'Personal insights')}</h2>
          <h3>
            {daysWorked}/{dateList.length} {t('ngày có hoạt động', 'active days')}
          </h3>
          <p>
            {t('Huy hiệu hiện có', 'Badges earned')} ·{' '}
            {badges(s).filter(([, n, target]) => n >= target).length} · {t('Cấp', 'Level')}{' '}
            {level(s.pet.total)}
          </p>
          <div className="hours">
            {hours.map((n, i) => (
              <span
                key={i}
                title={i + 'h · ' + n}
                style={{ height: Math.max(3, (100 * n) / Math.max(1, ...hours)) + '%' }}
              />
            ))}
          </div>
          <div className="studio-row">
            <small>00h</small>
            <small>12h</small>
            <small>23h</small>
          </div>
          <p>
            {tasks.length
              ? t('Giờ bạn hoàn thành nhiều việc nhất', 'Most completions at') + ' · ' + peak + 'h'
              : t(
                  'Hoàn thành việc đầu tiên để xem khung giờ thường làm việc.',
                  'Finish a task to start tracking your most active hours.',
                )}
          </p>
        </section>
      </div>
    </div>
  )
}
