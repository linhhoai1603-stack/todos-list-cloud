import {
  Menu,
  Plus,
  ListChecks,
  Timer,
  CalendarCheck2,
  HouseHeart,
  Users,
  ChartNoAxesCombined,
  Sparkles,
  Settings2,
} from 'lucide-react'
import { useState } from 'react'
import { Modal } from './TaskEditor'
import mark from './mark.svg'
import landscape from './landscape.svg'
import { Focus } from './Focus'
import { House } from './Home'
import { Social } from './Social'
import { Habits, Wrapped } from './Insights'
import { Assistant } from './Assistant'
import { Tools } from './Tools'
import { t } from './locale'
import { clock, type StudioState } from './studio'
import './studio.css'

const pages = [
  ['work', t('Công việc', 'Tasks'), ListChecks],
  ['focus', t('Tập trung', 'Focus'), Timer],
  ['habits', t('Thói quen', 'Habits'), CalendarCheck2],
  ['house', t('Nhà thú cưng', 'Pet home'), HouseHeart],
  ['friends', t('Bạn bè', 'Friends'), Users],
  ['report', t('Tổng kết', 'Recap'), ChartNoAxesCombined],
  ['assistant', t('Trợ lý', 'Assistant'), Sparkles],
  ['tools', t('Tiện ích', 'Tools'), Settings2],
] as const
export type Page = (typeof pages)[number][0]
const sections: [string, Page[]][] = [
  [t('Kế hoạch', 'Plan'), ['work', 'focus', 'habits', 'assistant']],
  [t('Khu vườn', 'Garden'), ['house', 'friends', 'report']],
  [t('Cá nhân', 'Personal'), ['tools']],
]
const screens = {
  focus: Focus,
  habits: Habits,
  house: House,
  friends: Social,
  report: Wrapped,
  assistant: Assistant,
  tools: Tools,
}
export function Studio({
  s,
  page,
  select,
  add,
}: {
  s: StudioState
  page: Page
  select: (p: Page) => void
  add?: () => void
}) {
  const [more, showMore] = useState(false)
  const Current = page === 'work' ? null : screens[page]
  const requests = s.info?.friends.filter((f) => f.status === 'incoming').length
  function link(key: Page, short?: string) {
    const [, label, Icon] = pages.find(([k]) => k === key)!
    return (
      <button
        key={key}
        aria-label={label}
        aria-pressed={page === key}
        onClick={() => {
          showMore(false)
          select(key)
          window.scrollTo(0, 0)
        }}
      >
        <Icon />
        {short || label}
        {key === 'focus' && s.active && <span className="nav-time">{clock(s.left)}</span>}
        {key === 'friends' && !!requests && <b>{requests}</b>}
      </button>
    )
  }
  return (
    <>
      <aside className="studio-dock" aria-label={t('Tính năng', 'Features')}>
        <div className="brand">
          <img src={mark} alt="" width="34" height="34" /> Daylist
        </div>
        {sections.map(([heading, keys]) => (
          <div key={heading} className="side-section">
            <h2>{heading}</h2>
            {keys.map((k) => link(k))}
          </div>
        ))}
        <img className="side-view" src={landscape} alt="" />
      </aside>
      <div className="phone-bar" role="navigation" aria-label={t('Điều hướng', 'Navigation')}>
        {link('work', t('Việc', 'Tasks'))}
        {link('focus')}
        {add && (
          <button
            className="phone-create"
            aria-label={t('Tạo công việc', 'Create task')}
            onClick={add}
          >
            <Plus />
          </button>
        )}
        {link('house', t('Thú cưng', 'Pet'))}
        <button
          onClick={() => showMore(true)}
          aria-haspopup="dialog"
          aria-pressed={!['work', 'focus', 'house'].includes(page)}
        >
          <Menu />
          {t('Khác', 'More')}
          {!!requests && <b>{requests}</b>}
        </button>
      </div>
      {more && (
        <Modal name={t('Khám phá', 'Explore')} close={() => showMore(false)}>
          <div className="phone-options">
            {pages.filter(([k]) => !['work', 'focus', 'house'].includes(k)).map(([k]) => link(k))}
          </div>
        </Modal>
      )}
      {s.note && (
        <p role="status" className="studio-tip">
          {s.note}
        </p>
      )}
      {Current && (
        <div className="studio">
          {s.error && (
            <p role="alert">
              {s.error}{' '}
              <button
                className="link-btn"
                onClick={() => {
                  s.report('')
                  s.reload()
                }}
              >
                {t('Tải lại', 'Reload')}
              </button>
            </p>
          )}
          {s.info && s.pet ? (
            <Current s={{ ...s, info: s.info, pet: s.pet }} />
          ) : (
            !s.error && <p>{t('Đang tải…', 'Loading…')}</p>
          )}
        </div>
      )}
    </>
  )
}
