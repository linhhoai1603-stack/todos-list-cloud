import { useState } from 'react'
import { CalendarSync } from 'lucide-react'
import { request } from './api'
import { t } from './locale'
import { Modal } from './TaskEditor'

const defaults = {
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  at_time: '00:00:00',
  starts: '',
  ends: '',
  rollover: false,
}
const label = t('Hằng ngày', 'Daily')

type Template = { id: string; name: string; titles: string[] }
export function DailyList({
  notify,
  reload,
}: {
  notify: (message: string) => void
  reload: () => Promise<void>
}) {
  const [templates, setTemplates] = useState<Template[]>([])
  const [name, setName] = useState('')
  async function template(action: 'save' | 'delete' | 'apply', id = '') {
    setBusy(true)
    setError('')
    try {
      if (action === 'save') await request('/templates', 'POST', { name, titles })
      else await request('/templates/' + id, action === 'delete' ? 'DELETE' : 'POST')
      if (action === 'apply') {
        await reload()
        setOpen(false)
        notify(t('Đã thêm việc từ mẫu.', 'Template tasks added.'))
      } else {
        setTemplates(await request<Template[]>('/templates'))
        setName('')
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const [schedule, setSchedule] = useState(defaults)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const titles = [
    ...new Set(
      draft
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ]

  async function edit() {
    setBusy(true)
    setError('')
    try {
      const saved = await request<(typeof defaults & { titles: string[] }) | null>('/routine')
      setSchedule(
        saved ? { ...saved, starts: saved.starts || '', ends: saved.ends || '' } : defaults,
      )
      setDraft(saved?.titles.join('\n') || '')
      setTemplates(await request<Template[]>('/templates'))
      setName('')
      setOpen(true)
    } catch (e) {
      notify((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    setBusy(true)
    setError('')
    try {
      await request('/routine', 'POST', {
        ...schedule,
        titles,
        starts: schedule.starts || null,
        ends: schedule.ends || null,
      })
      setOpen(false)
      notify(
        titles.length
          ? t('Đã lưu lịch hằng ngày.', 'Schedule saved.')
          : t('Đã tắt lịch hằng ngày.', 'Daily list disabled.'),
      )
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className="secondary"
        onClick={edit}
        disabled={busy}
        title={label}
        aria-label={label}
      >
        <CalendarSync className="hidden sm:block" />
        {label}
      </button>
      {open && (
        <Modal name={t('Việc hằng ngày', 'Daily tasks')} close={() => setOpen(false)}>
          <p className="mb-4 text-sm">
            {t(
              'Lịch mới bắt đầu sớm nhất từ ngày mai, theo giờ Việt Nam. Hạn mặc định là 23:59.',
              'New schedules start tomorrow or later, Vietnam time (UTC+7). Default deadline is 23:59.',
            )}
          </p>
          <label className="block text-sm font-semibold">
            {t('Mỗi dòng một việc', 'One task per line')}
            <textarea
              className="field mt-2 block w-full p-3 text-base font-normal"
              rows={4}
              value={draft}
              disabled={busy}
              placeholder={t(
                'Đi bộ 20 phút\nĐọc sách\nÔn tiếng Anh',
                'Walk 20 minutes\nRead\nStudy English',
              )}
              onChange={(e) => setDraft(e.target.value)}
            />
          </label>
          <p className="my-3 text-sm">
            {titles.length}/50 ·{' '}
            {t(
              'Bỏ qua dòng trùng. Để trống để tắt lịch.',
              'Duplicates are skipped. Clear to disable.',
            )}
          </p>
          <details className="mb-3 rounded-xl border border-line p-3">
            <summary className="cursor-pointer font-semibold">
              {t('Mẫu công việc', 'Task templates')} · {templates.length}
            </summary>
            <p className="my-2 text-sm">
              {t(
                'Lưu các dòng trên thành mẫu. Trùng tên sẽ cập nhật mẫu. Thêm ngay không đổi lịch.',
                'Save the lines above. Same names overwrite. Add now leaves the schedule unchanged.',
              )}
            </p>
            <input
              className="field w-full p-2"
              placeholder={t('Tên mẫu', 'Template name')}
              maxLength={48}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button
              type="button"
              disabled={busy || !name.trim() || !titles.length || titles.length > 50}
              className="secondary my-2"
              onClick={() => template('save')}
            >
              {t('Lưu mẫu', 'Save template')}
            </button>
            {templates.map((x) => (
              <div key={x.id} className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="break-all font-semibold"
                  onClick={() => {
                    setDraft(x.titles.join('\n'))
                    setName(x.name)
                  }}
                >
                  {x.name} ({x.titles.length})
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => template('apply', x.id)}
                >
                  {t('Thêm ngay', 'Add now')}
                </button>
                <button type="button" disabled={busy} onClick={() => template('delete', x.id)}>
                  {t('Xóa mẫu', 'Delete template')}
                </button>
              </div>
            ))}
          </details>
          <fieldset className="mb-4 grid gap-3 text-sm" disabled={busy}>
            <div className="flex justify-between gap-1">
              {defaults.weekdays.map((d) => (
                <button
                  key={d}
                  type="button"
                  className="secondary min-h-9 flex-1 !p-0"
                  aria-pressed={schedule.weekdays.includes(d)}
                  onClick={() =>
                    setSchedule({
                      ...schedule,
                      weekdays: schedule.weekdays.includes(d)
                        ? schedule.weekdays.filter((x) => x !== d)
                        : [...schedule.weekdays, d],
                    })
                  }
                >
                  {t(
                    d === 7 ? 'CN' : 'T' + (d + 1),
                    ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'][d - 1],
                  )}
                </button>
              ))}
            </div>
            <label>
              {t('Giờ tạo', 'Create at')}{' '}
              <input
                className="field p-2"
                type="time"
                value={schedule.at_time.slice(0, 5)}
                onChange={(e) =>
                  setSchedule({
                    ...schedule,
                    at_time: e.target.value ? e.target.value + ':00' : '',
                  })
                }
              />
            </label>
            <div className="flex flex-wrap gap-2">
              {(['starts', 'ends'] as const).map((k) => (
                <label key={k} className="min-w-0 flex-1">
                  {k === 'starts' ? t('Bắt đầu', 'Start') : t('Kết thúc', 'End')}
                  <input
                    className="field block w-full min-w-0 p-2"
                    type="date"
                    value={schedule[k]}
                    onChange={(e) => setSchedule({ ...schedule, [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={schedule.rollover}
                onChange={(e) => setSchedule({ ...schedule, rollover: e.target.checked })}
              />
              {t(
                'Chuyển việc chưa xong sang ngày mới, tránh tạo trùng',
                'Carry unfinished tasks forward without duplicates',
              )}
            </label>
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <button
            type="button"
            className="primary w-full"
            disabled={
              busy ||
              titles.length > 50 ||
              (titles.length > 0 && (!schedule.at_time || !schedule.weekdays.length))
            }
            onClick={save}
          >
            {titles.length ? t('Lưu lịch', 'Save schedule') : t('Tắt lịch', 'Disable schedule')}
          </button>
        </Modal>
      )}
    </>
  )
}
