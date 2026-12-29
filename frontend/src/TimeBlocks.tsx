import { useEffect, useState } from 'react'
import { request, type Todo } from './api'
import { t } from './locale'

type Block = { task: string; slot: string }
export function TimeBlocks({ date, items }: { date: Date; items: Todo[] }) {
  const [blocks, set] = useState<Block[]>([])
  const [selected, choose] = useState('')
  const [error, report] = useState('')
  const [busy, lock] = useState(false)
  const tasks = items.filter((item) => !item.completed)
  useEffect(() => {
    let stale = false
    request<Block[]>('/blocks')
      .then((data) => {
        if (!stale) set(data)
      })
      .catch((e) => report(e.message))
    return () => {
      stale = true
    }
  }, [])
  async function assign(task: string, slot: string | null) {
    if (!task || busy) return
    lock(true)
    report('')
    try {
      await request('/blocks', 'POST', { task, slot })
      set((old) => [...old.filter((b) => b.task !== task), ...(slot ? [{ task, slot }] : [])])
      choose('')
    } catch (e) {
      report((e as Error).message)
    } finally {
      lock(false)
    }
  }
  return (
    <details className="mt-4">
      <summary className="cursor-pointer font-semibold">
        {t('Xếp lịch 30 phút', '30-minute blocks')}
      </summary>
      <p className="my-2 text-sm">
        {t(
          'Chọn việc rồi nhấn ô trống, hoặc kéo thả. Mỗi việc có một khung giờ riêng, không đổi hạn. Nhấn ô đã xếp để bỏ.',
          'Pick a task and tap a slot or drag it in. One slot per task. Tap an occupied slot to clear it. Deadlines stay unchanged.',
        )}
      </p>
      <select
        className="field mb-3 w-full p-2"
        aria-label={t('Việc cần xếp', 'Task to schedule')}
        value={selected}
        onChange={(e) => choose(e.target.value)}
      >
        <option value="">{t('Chọn việc', 'Choose task')}</option>
        {tasks.map((x) => (
          <option key={x.id} value={x.id}>
            {x.title}
          </option>
        ))}
      </select>
      {error && <p role="alert">{error}</p>}
      <div className="grid max-h-80 grid-cols-2 gap-2 overflow-auto sm:grid-cols-4">
        {Array.from({ length: 48 }, (_, i) => {
          const start = new Date(date)
          start.setHours(Math.floor(i / 2), (i % 2) * 30, 0, 0)
          const id = blocks.find((b) => Date.parse(b.slot) === +start)?.task
          const task = tasks.find((x) => x.id === id)
          return (
            <button
              key={i}
              disabled={busy}
              className="secondary min-w-0 flex-col !p-2"
              aria-pressed={!!task}
              draggable={!!task}
              onDragStart={(e) => e.dataTransfer.setData('text/daylist', task?.id || '')}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                const id = e.dataTransfer.getData('text/daylist')
                if (!task && tasks.some((x) => x.id === id)) void assign(id, start.toISOString())
              }}
              onClick={() => assign(task?.id || selected, task ? null : start.toISOString())}
            >
              {start.toTimeString().slice(0, 5)}
              {task && <span className="w-full truncate">{task.title}</span>}
            </button>
          )
        })}
      </div>
    </details>
  )
}
