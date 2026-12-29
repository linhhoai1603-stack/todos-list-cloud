import { useState, useCallback, useEffect, useRef } from 'react'
import { request, api, tasks, type Account, type Team, type Todo, type Options } from './api'
import type { Outfit } from './GardenArt'
import { t } from './locale'
import { cacheList } from './Offline'

export type Habitat = Outfit & { total: number; home: string[] }
export type ActivityDay = { title: string; id: string; archived: boolean; checks: string[] }
export type Friend = {
  id: string
  username: string
  status: 'sent' | 'incoming' | 'friend'
  watered: boolean
}
export type Session = {
  id: string
  room: string | null
  minutes: number
  end: string | null
  paused: number | null
  task: string | null
}
export type Overview = {
  now: string
  active: Session | null
  trees: number
  water: number
  home: string[]
  forest: { at: string; minutes: number }[]
  flowers: string[]
  habits: ActivityDay[]
  friends: Friend[]
}
export const dateKey = (d: Date) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
export function days(n: number, now: Date = new Date()) {
  return Array.from(
    { length: n },
    (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i - n + 1),
  )
}
export const clock = (ms: number) => {
  const seconds = Math.ceil(Math.max(0, ms) / 1000)
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
export function useStudio(user: Account, teams: Team[], version: number, page: string) {
  const visible = page !== 'work'
  const roomVisible = page === 'focus' || page === 'friends'
  const [info, set] = useState<Overview>()
  const [pet, updatePet] = useState<Habitat>()
  const [options, configure] = useState<Options>()
  const [todos, fill] = useState<Todo[]>([])
  const [error, report] = useState('')
  const [note, say] = useState('')
  const [busy, lock] = useState(false)
  const [offset, calibrate] = useState(0)
  const [now, tick] = useState(Date.now())
  const seq = useRef(0)
  const refresh = useCallback(async () => {
    const n = ++seq.current
    const data = await request<Overview>('/studio')
    if (n !== seq.current) return
    set(data)
    calibrate(Date.parse(data.now) - Date.now())
    tick(Date.now())
    if (visible) {
      const [garden, items] = await Promise.all([request<Habitat>('/garden'), tasks('').list()])
      if (n === seq.current) {
        updatePet({ ...garden, home: data.home })
        cacheList(user.id, items)
        fill(items)
      }
    }
  }, [visible, user.id])
  const reload = useCallback(() => {
    void refresh().catch((e) => report(e.message))
  }, [refresh])
  useEffect(() => {
    reload()
    window.addEventListener('focus', reload)
    return () => {
      seq.current++
      window.removeEventListener('focus', reload)
    }
  }, [reload, version])
  useEffect(() => {
    if (visible)
      void api
        .options()
        .then(configure)
        .catch((e) => report(e.message))
  }, [visible])
  const active = info?.active
  useEffect(() => {
    if (!active?.end && !visible) return
    const id = window.setInterval(() => tick(Date.now()), active?.end || roomVisible ? 1000 : 60000)
    return () => clearInterval(id)
  }, [active?.end, visible, roomVisible])
  const serverTime = now + offset
  const left = active?.paused ?? (active?.end ? Date.parse(active.end) - serverTime : 0)
  const expired = !!active?.end && left <= 0
  useEffect(() => {
    if (!expired) return
    say(
      t('Đã trồng thêm một cây. Nghỉ mắt một chút nhé!', 'A new tree has grown. Time for a break!'),
    )
    reload()
    const timer = setInterval(reload, 10000)
    return () => clearInterval(timer)
  }, [expired, reload])
  useEffect(() => {
    if (!note) return
    const id = setTimeout(() => say(''), 6000)
    return () => clearTimeout(id)
  }, [note])
  async function act(body: object, message = '', path = '/studio') {
    lock(true)
    report('')
    say('')
    try {
      await request(path, 'POST', body)
      await refresh()
      say(message)
      return true
    } catch (e) {
      report((e as Error).message)
      reload()
      return false
    } finally {
      lock(false)
    }
  }
  return {
    user,
    teams,
    info,
    pet,
    options,
    todos,
    active,
    serverTime,
    left,
    note,
    say,
    error,
    report,
    act,
    busy,
    reload,
  }
}
export type StudioState = ReturnType<typeof useStudio>
export type Ready = StudioState & { info: Overview; pet: Habitat }
