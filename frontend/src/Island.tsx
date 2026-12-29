import { useState, useEffect } from 'react'
import { request } from './api'
import { Companion, Evolution } from './GardenArt'
import type { Ready } from './studio'
import { t } from './locale'

const plots = [
  [125, 123],
  [242, 92],
  [359, 123],
  [108, 198],
  [242, 231],
  [376, 198],
]
const catalog = {
  palm: [
    t('Dừa biển', 'Palm'),
    <g key="palm">
      <path d="M5 0 Q-13 -23 1 -53" stroke="#98572f" strokeWidth="9" />
      <path
        fill="#288557"
        d="M0 -50Q-29 -79 -41 -39L-6 -49Q-33 -45 -23 -21L1 -49Q12 -28 28 -25L6 -50L42 -39Q35 -70 4 -54Q20 -85 -6 -79Z"
      />
      <circle cy="-47" r="7" fill="#bf702e" />
    </g>,
  ],
  tent: [
    t('Lều trại', 'Tent'),
    <g key="tent">
      <path fill="#ef9257" d="M-40 0L-11 -52H16L42 0Z" />
      <path fill="#ffe3a3" d="M-40 0L-11 -52L17 0Z" />
      <path fill="#803f38" d="M-26 0L-11 -33L4 0Z" />
    </g>,
  ],
  pond: [
    t('Ao sen', 'Lotus pond'),
    <g key="pond">
      <ellipse cy="-10" rx="45" ry="19" fill="#69cfe0" stroke="#fff2cb" strokeWidth="5" />
      <ellipse cx="10" cy="-8" rx="16" ry="7" fill="#409860" />
      <path fill="#ffb4cd" d="M10 -9Q-10 -14 0 -26L7 -20L10 -32L16 -21L25 -26Q27 -10 10 -9" />
    </g>,
  ],
  mill: [
    t('Cối xay', 'Windmill'),
    <g key="mill">
      <path fill="#fff2bf" d="M-22 0L-12 -57H12L22 0Z" />
      <path fill="#e68049" d="M-22 -48L0 -75L22 -48Z" />
      {[30, 120, 210, 300].map((a) => (
        <path
          key={a}
          transform={'translate(0 -48) rotate(' + a + ')'}
          d="M0 0V-35H10L4 0Z"
          fill="#fffaf0"
          stroke="#995638"
          strokeWidth="2"
        />
      ))}
    </g>,
  ],
  cabin: [
    t('Nhà gỗ', 'Cabin'),
    <g key="cabin">
      <path fill="#edac64" d="M-30 0V-37H30V0Z" />
      <path fill="#96463e" d="M-41 -32L0 -69L41 -32Z" />
      <path fill="#824737" d="M-7 0V-23H7V0Z" />
      <circle cy="-41" r="6" fill="#fff2be" />
    </g>,
  ],
  beacon: [
    t('Hải đăng', 'Lighthouse'),
    <g key="beacon">
      <path fill="#fff" d="M-19 0L-10 -75H10L19 0Z" />
      <path
        fill="#db5445"
        d="M-17 -14L-14 -35H14L17 -14ZM-12 -50L-10 -64H10L12 -50ZM-20 -78L0 -94L20 -78Z"
      />
      <path fill="#ffee8a" stroke="#244951" strokeWidth="3" d="M-10 -78H10V-64H-10Z" />
    </g>,
  ],
} as const
type Item = keyof typeof catalog
type IslandData = {
  balance: number
  items: { item: Item; position: number | null }[]
  shop: [Item, number][]
}
export function Island({ s }: { s: Ready }) {
  const [data, set] = useState<IslandData>()
  const [plot, select] = useState(0)
  const [error, report] = useState('')
  const [busy, lock] = useState(false)
  useEffect(() => {
    let active = true
    request<IslandData>('/island')
      .then((d) => {
        if (active) set(d)
      })
      .catch((e) => report(e.message))
    return () => {
      active = false
    }
  }, [s.pet.total, s.info.trees])
  async function place(item: Item, position: number | null) {
    lock(true)
    report('')
    try {
      await request('/island', 'POST', { item, position })
      set(await request<IslandData>('/island'))
    } catch (e) {
      report((e as Error).message)
    } finally {
      lock(false)
    }
  }
  const here = data?.items.find((x) => x.position === plot)
  return (
    <section className="studio-card">
      <div className="studio-row">
        <h2>{t('Đảo của tôi', 'My island')}</h2>
        <strong>{data?.balance ?? '…'} DayCoin</strong>
      </div>
      <p>
        {t(
          'Mỗi hoa +10 xu · Mỗi phiên tập trung hoàn tất +5 xu',
          'Each flower +10 · Each completed focus session +5',
        )}
      </p>
      <svg
        className="my-3 w-full rounded-2xl"
        viewBox="0 0 484 290"
        role="img"
        aria-label={t('Đảo của', 'Island of') + ' ' + s.pet.name}
      >
        <rect width="484" height="290" fill="#9ae0e4" />
        {[16, 62, 197, 254].map((y, i) => (
          <path
            key={y}
            transform={'translate(' + (i % 2 ? 399 : 14) + ' ' + y + ')'}
            d="M0 0q9 6 18 0t18 0t18 0"
            fill="none"
            stroke="#ddffff"
            strokeWidth="4"
          />
        ))}
        <ellipse cx="242" cy="164" rx="211" ry="115" fill="#62bcc7" />
        <ellipse
          cx="242"
          cy="154"
          rx="207"
          ry="114"
          fill="#ffdb96"
          stroke="#fff5cd"
          strokeWidth="8"
        />
        <ellipse cx="242" cy="145" rx="191" ry="98" fill="#ade398" />
        {plots.map(([x, y], i) => {
          const piece = data?.items.find((it) => it.position === i)
          return (
            <g key={i} transform={'translate(' + x + ' ' + y + ')'}>
              <ellipse
                rx="45"
                ry="16"
                fill={plot === i ? '#fff2b8' : '#79c788'}
                stroke={plot === i ? '#986134' : 'none'}
                strokeWidth="3"
              />
              {piece ? (
                catalog[piece.item][1]
              ) : (
                <text textAnchor="middle" y="6" fontWeight="bold" fontSize="18" fill="#215542">
                  {i + 1}
                </text>
              )}
            </g>
          )
        })}
        <g transform="translate(242 175) scale(.51)">
          <Evolution total={s.pet.total} />
          <Companion pet={s.pet.pet} item={s.pet.item} happy />
        </g>
      </svg>
      <p>
        {t(
          'Chọn ô rồi mua hoặc di chuyển đồ. Đồ bị thay sẽ về kho.',
          'Select a plot to buy or move items. Replaced items go to storage.',
        )}
      </p>
      <div className="my-3 grid grid-cols-6 gap-1">
        {plots.map((_, i) => (
          <button
            className="secondary !px-0"
            key={i}
            aria-pressed={i === plot}
            onClick={() => select(i)}
          >
            {i + 1}
          </button>
        ))}
      </div>
      {here && (
        <button className="secondary mb-2" disabled={busy} onClick={() => place(here.item, null)}>
          {t('Cất', 'Store')} {catalog[here.item][0]}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        {data?.shop.map(([item, cost]) => {
          const owned = data.items.some((x) => x.item === item)
          return (
            <button
              key={item}
              className="secondary flex-col !px-1"
              disabled={busy || here?.item === item || (!owned && cost > data.balance)}
              onClick={() => place(item, plot)}
            >
              <svg className="!h-12 !w-14" viewBox="-52 -98 104 110">
                {catalog[item][1]}
              </svg>
              {catalog[item][0]}
              <small>
                {owned
                  ? here?.item === item
                    ? t('Đã đặt', 'Placed')
                    : t('Đặt vào ô', 'Place here')
                  : t('Mua · ', 'Buy · ') + cost}
              </small>
            </button>
          )
        })}
      </div>
      <p className="mt-3">
        {t('Huy hiệu Kiến trúc sư', 'Architect badge')} ·{' '}
        {data?.items.length === 6 ? '✓' : (data?.items.length ?? 0) + '/6'}
      </p>
    </section>
  )
}
