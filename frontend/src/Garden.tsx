import { t as word, english as englishLang } from './locale'
import { useEffect, useState, useRef, useCallback } from 'react'
import {
  Cat,
  Dog,
  Rabbit,
  Check,
  ChevronRight,
  Download,
  Flower2,
  Heart,
  LockKeyhole,
  PawPrint,
  Sprout,
  Shirt,
  X,
} from 'lucide-react'
import { request } from './api'
import {
  Meadow,
  Trinket,
  Flower,
  accessories,
  pets,
  type Pet,
  type Item,
  type Outfit,
} from './GardenArt'
import { downloadPostcard, level } from './postcard'
import './garden.css'

type Progress = Outfit & { total: number; recent: string[]; items: [Item, number][] }
const mascots = { cat: Cat, bunny: Rabbit, pup: Dog }
const tomorrow = (date: Date, offset: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset)

function Week({ recent }: { recent: string[] }) {
  const [today, setDay] = useState(() => new Date())
  useEffect(() => {
    const timer = setTimeout(
      () => setDay(new Date()),
      Math.max(1, +tomorrow(today, 1) - Date.now() + 50),
    )
    return () => clearTimeout(timer)
  }, [today])
  const counts = new Map<string, number>()
  for (const time of recent) {
    const key = new Date(time).toDateString()
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  return (
    <ol
      className="garden-week"
      aria-label={word('Hoa trong 7 ngày gần đây', 'Flowers over the past 7 days')}
    >
      {Array.from({ length: 7 }, (_, i) => {
        const date = tomorrow(today, i - 6)
        const count = counts.get(date.toDateString()) || 0
        const label = date.toLocaleDateString(englishLang ? 'en-US' : 'vi-VN')
        return (
          <li
            key={label}
            aria-label={label + ' · ' + count + ' ' + word('bông hoa', 'flowers')}
            title={label + ' · ' + count + ' ' + word('bông hoa', 'flowers')}
          >
            <small>
              {i === 6
                ? word('Hôm nay', 'Today')
                : [
                    word('CN', 'Sun'),
                    word('T2', 'Mon'),
                    word('T3', 'Tue'),
                    word('T4', 'Wed'),
                    word('T5', 'Thu'),
                    word('T6', 'Fri'),
                    word('T7', 'Sat'),
                  ][date.getDay()]}
            </small>
            <svg viewBox="-18 -16 36 45" aria-hidden="true">
              <ellipse cy="24" rx="15" ry="3" fill="#75a275" opacity=".24" />
              <path d={count ? 'M0 24V5' : 'M0 24V18'} stroke="#418758" strokeWidth="2.3" />
              <path
                d="M0 22Q-13 22 -12 14Q-4 13 0 22M0 22Q1 11 12 12Q9 21 0 22"
                fill={count ? '#54ab68' : '#8fbb91'}
              />
              {count > 0 && (
                <Flower color={count >= 5 ? '#b699fa' : count >= 3 ? '#ff8889' : '#ffe074'} />
              )}
            </svg>
            <b>{count || '·'}</b>
          </li>
        )
      })}
    </ol>
  )
}

function GardenPanel({
  garden,
  dark,
  close,
  onSave,
  muted,
  setMuted,
}: {
  garden: Progress
  dark: boolean
  close: () => void
  onSave: (garden: Progress) => void
  muted: boolean
  setMuted: (value: boolean) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const scene = useRef<HTMLButtonElement>(null)
  const [draft, edit] = useState<Outfit | null>(null)
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  const [pat, setPat] = useState(0)
  const active = draft || garden
  const { total, items } = garden
  const next = items.find(([, n]) => n > total)
  const unlocked = items.filter(([, n]) => n <= total).length
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    if (!pat) return
    const timer = setTimeout(() => setPat(0), 1600)
    return () => clearTimeout(timer)
  }, [pat])
  function tab(change: boolean) {
    fail('')
    edit(change ? { name: garden.name, pet: garden.pet, item: garden.item } : null)
  }
  async function save() {
    if (!draft || busy) return
    setBusy(true)
    fail('')
    try {
      const updated = await request<Progress>('/garden', 'PATCH', draft)
      onSave(updated)
      edit(null)
    } catch (e) {
      fail((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function postcard() {
    const svg = scene.current?.querySelector('svg.meadow')
    if (!(svg instanceof SVGSVGElement)) return
    fail('')
    try {
      await downloadPostcard(svg, garden.name, total)
    } catch {
      fail(word('Không tải được bưu thiếp. Hãy thử lại.', 'Cannot save the postcard. Try again.'))
    }
  }
  return (
    <dialog
      ref={dialog}
      className={'garden-panel' + (muted ? ' quiet' : '')}
      aria-label={word('Khu vườn của tôi', 'My garden')}
      onCancel={close}
    >
      <div className="garden-view">
        <button
          ref={scene}
          className="garden-play"
          aria-label={word('Vuốt ve thú cưng', 'Pet your companion')}
          onClick={() => setPat((p) => p + 1)}
        >
          <Meadow {...active} total={total} dark={dark} happy={!!pat} />
          <span>
            <Heart fill={pat ? '#ef766e' : 'none'} />{' '}
            {pat ? word('Thích quá!', 'Lovely!') : word('Vuốt ve', 'Pet me')}
          </span>
        </button>
        <button
          className="icon-btn garden-close"
          aria-label={word('Đóng khu vườn', 'Close garden')}
          onClick={close}
        >
          <X />
        </button>
      </div>
      <section className="garden-body">
        <div className="garden-title">
          <h2>{active.name.trim() || pets[active.pet]}</h2>
          <span>
            {word('Cấp', 'Level')} {level(total)}
          </span>
          <b>
            <Flower2 />
            {total} {word('hoa', 'flowers')}
          </b>
        </div>
        <div className="garden-meter">
          <progress
            aria-label={word('Tiến độ lên cấp', 'Level progress')}
            max={5}
            value={total % 5}
          />
          <small>
            {word('Còn', 'Just')} {5 - (total % 5)} {word('hoa lên cấp', 'flowers to level up')}
          </small>
        </div>
        <div className="garden-tabs">
          <button disabled={busy} aria-pressed={!draft} onClick={() => tab(false)}>
            <Sprout />
            {word('Khu vườn', 'Garden')}
          </button>
          <button
            disabled={busy}
            aria-pressed={!!draft}
            onClick={() => {
              if (!draft) tab(true)
            }}
          >
            <Shirt />
            {word('Tủ đồ ·', 'Wardrobe ·')} {unlocked}/{items.length}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {draft ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            <fieldset disabled={busy}>
              <div className="garden-naming">
                <label>
                  {word('Tên thú cưng', 'Pet name')}
                  <input
                    className="field"
                    required
                    maxLength={20}
                    value={draft.name}
                    onChange={(e) => edit({ ...draft, name: e.target.value })}
                  />
                </label>
                <div className="pet-choices">
                  {(Object.keys(pets) as Pet[]).map((p) => {
                    const Icon = mascots[p]
                    return (
                      <button
                        type="button"
                        key={p}
                        aria-pressed={p === draft.pet}
                        onClick={() => edit({ ...draft, pet: p })}
                      >
                        <Icon />
                        {pets[p]}
                      </button>
                    )
                  })}
                </div>
              </div>
              <h3>{word('Chọn phụ kiện', 'Choose an accessory')}</h3>
              <div className="wardrobe">
                {items.map(([item, n]) => (
                  <button
                    type="button"
                    key={item}
                    aria-pressed={draft.item === item}
                    disabled={total < n}
                    onClick={() => edit({ ...draft, item })}
                  >
                    <Trinket item={item} />
                    {accessories[item]}
                    <small>
                      {total < n ? (
                        <>
                          <LockKeyhole />
                          {n} {word('hoa', 'flowers')}
                        </>
                      ) : draft.item === item ? (
                        <>
                          <Check />
                          {word('Đã chọn', 'Selected')}
                        </>
                      ) : (
                        word('Đã mở', 'Unlocked')
                      )}
                    </small>
                  </button>
                ))}
              </div>
              <button disabled={!draft.name.trim()} className="primary w-full mt-4">
                <Check />
                {word('Lưu thay đổi', 'Save changes')}
              </button>
            </fieldset>
          </form>
        ) : (
          <>
            <button className="garden-next" onClick={() => tab(true)}>
              {next ? <Trinket item={next[0]} /> : <PawPrint />}
              <span>
                <strong>
                  {next
                    ? word('Sắp mở ·', 'Next ·') + ' ' + accessories[next[0]]
                    : word('Đã mở đủ bộ phụ kiện!', 'All accessories unlocked!')}
                </strong>
                {next
                  ? word('Hoàn thành thêm', 'Complete') +
                    ' ' +
                    (next[1] - total) +
                    ' ' +
                    word('việc để mở khóa.', 'more tasks to unlock.')
                  : word('Thử phối đồ cho bạn đồng hành.', 'Try a new outfit.')}
              </span>
              <ChevronRight />
            </button>
            <h3>{word('7 ngày trong vườn', '7 days in the garden')}</h3>
            <Week recent={garden.recent} />
            <p className="garden-note">
              {word(
                'Lần đầu bạn hoàn thành mỗi việc, một bông hoa sẽ nở. Nghỉ ngày nào cũng được, vườn vẫn ở đây.',
                'A flower blooms the first time you finish each task. Your garden will be here whenever you return.',
              )}
            </p>
            <button className="secondary w-full mt-4" onClick={() => void postcard()}>
              <Download />
              {word('Tải bưu thiếp', 'Download postcard')}
            </button>
            <div className="garden-options">
              <small>
                {word(
                  'Ảnh chỉ hiện vườn, tên thú cưng và thành tích.',
                  'The image shows only your garden, pet name and progress.',
                )}
              </small>
              <label>
                <input
                  type="checkbox"
                  checked={!muted}
                  onChange={(e) => setMuted(!e.target.checked)}
                />{' '}
                {word('Hiệu ứng', 'Effects')}
              </label>
            </div>
          </>
        )}
      </section>
    </dialog>
  )
}

export function Garden({ version, dark, user }: { version: number; dark: boolean; user: string }) {
  const key = 'daylist.quiet.' + user
  const [muted, mute] = useState(() => localStorage.getItem(key) === '1')
  const [garden, set] = useState<Progress>()
  const [error, fail] = useState(false)
  const [open, show] = useState(false)
  const [celebration, cheer] = useState('')
  const prev = useRef<number | null>(null)
  const sequence = useRef(0)
  const apply = useCallback((data: Progress) => {
    const old = prev.current
    if (old !== null && old < data.total) {
      const item = data.items.find(([, n]) => old < n && n <= data.total)
      cheer(
        '+' +
          (data.total - old) +
          ' ' +
          word('hoa', 'flowers') +
          (item
            ? ' ' + word('· Mở', '· Unlocked') + ' ' + accessories[item[0]]
            : level(data.total) > level(old)
              ? ' ' + word('· Lên cấp', '· Level') + ' ' + level(data.total)
              : ' · ' + data.name + ' ' + word('vui quá!', 'is happy!')),
      )
    }
    prev.current = data.total
    set(data)
    fail(false)
  }, [])
  const refresh = useCallback(async () => {
    const seq = ++sequence.current
    try {
      const data = await request<Progress>('/garden')
      if (seq === sequence.current) apply(data)
    } catch {
      if (seq === sequence.current) fail(true)
    }
  }, [apply])
  useEffect(() => {
    void refresh()
    window.addEventListener('focus', refresh)
    return () => {
      sequence.current++
      window.removeEventListener('focus', refresh)
    }
  }, [refresh, version])
  useEffect(() => {
    if (!celebration) return
    const t = setTimeout(() => cheer(''), 3200)
    return () => clearTimeout(t)
  }, [celebration, garden?.total])
  const happy = !!celebration && !muted
  return (
    <>
      <button
        className={'garden-entrance' + (muted ? ' quiet' : '')}
        aria-label={
          error ? word('Tải lại khu vườn', 'Reload garden') : word('Mở khu vườn', 'Open garden')
        }
        disabled={!garden && !error}
        onClick={() => {
          if (error) void refresh()
          else show(true)
        }}
      >
        {garden && <Meadow {...garden} happy={happy} dark={dark} />}
        <span className="garden-tag">
          <PawPrint />
          <b>
            {error
              ? word('Thử lại', 'Retry')
              : garden
                ? <><span className="garden-prefix">{word('Vườn của', 'Garden of')} </span>{garden.name}</>
                : word('Khu vườn', 'Garden')}
          </b>
          {garden && (
            <>
              <Flower2 />
              {garden.total}
            </>
          )}
          <ChevronRight />
        </span>
        <span role="status" className="bloom-toast">
          {happy ? celebration : ''}
        </span>
      </button>
      {open && garden && (
        <GardenPanel
          garden={garden}
          dark={dark}
          close={() => show(false)}
          muted={muted}
          setMuted={(value) => {
            mute(value)
            localStorage.setItem(key, value ? '1' : '0')
          }}
          onSave={(data) => {
            sequence.current++
            apply(data)
          }}
        />
      )}
    </>
  )
}
