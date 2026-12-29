import {
  Armchair,
  BookOpen,
  Flower2,
  LampDesk,
  LockKeyhole,
  Stars,
  Frame,
  Trophy,
  Check,
} from 'lucide-react'
import { Island } from './Island'
import { Companion, Evolution } from './GardenArt'
import { level } from './postcard'
import type { Habitat, Ready } from './studio'
import { t } from './locale'

const furniture = [
  ['rug', t('Thảm', 'Rug'), Frame, 0],
  ['plant', t('Cây xanh', 'Plant'), Flower2, 0],
  ['lamp', t('Đèn đọc', 'Lamp'), LampDesk, 1],
  ['shelf', t('Kệ sách', 'Books'), BookOpen, 3],
  ['sofa', t('Sofa', 'Sofa'), Armchair, 5],
  ['stars', t('Đèn sao', 'Starlights'), Stars, 10],
] as const
const stages = [
  [1, t('Bé con', 'Baby')],
  [5, t('Lấp lánh', 'Junior')],
  [10, t('Thám hiểm', 'Explorer')],
  [20, t('Hộ vệ', 'Guardian')],
  [30, t('Huyền thoại', 'Legend')],
  [50, t('Thần thoại', 'Mythic')],
] as const
export function RoomArt({ garden, study = false }: { garden: Habitat; study?: boolean }) {
  const { home, pet, item, total } = garden
  return (
    <svg className="room-art" viewBox="0 0 560 282" aria-hidden="true">
      <rect width="560" height="282" fill="#ffe3b8" />
      {Array.from({ length: 17 }, (_, i) => (
        <path key={i} d={`M${i * 34} 0v202`} stroke="#f5cd9f" strokeWidth="2" />
      ))}
      <path d="M0 193H560V282H0" fill="#e7a968" />
      <path d="M0 194H560M0 238H560M0 266H560" stroke="#c8865a" strokeWidth="4" />
      <rect
        x="179"
        y="24"
        width="202"
        height="142"
        rx="48"
        fill="#fffce2"
        stroke="#ad6440"
        strokeWidth="7"
      />
      <rect x="189" y="34" width="182" height="122" rx="38" fill="#93d4d5" />
      <circle cx="321" cy="71" r="19" fill="#ffea9c" />
      <path
        d="M189 106Q223 78 272 115T371 96V119Q371 157 332 157H227Q189 157 189 119Z"
        fill="#77ae83"
      />
      <path d="M280 30V160M182 93H376" stroke="#fffcdd" strokeWidth="8" />
      {home.includes('shelf') && (
        <g>
          <rect x="23" y="100" width="127" height="11" rx="3" fill="#9b5535" />
          {['#cb6451', '#ea9c49', '#40847b', '#e4bd4f', '#84689f'].map((c, i) => (
            <g key={c} transform={`translate(${36 + i * 20} 100) rotate(${i === 4 ? -10 : 0})`}>
              <rect y={-44 - (i % 2) * 10} width="17" height={44 + (i % 2) * 10} rx="2" fill={c} />
              <path d="M2 -9H15" stroke="#fff3d4" strokeWidth="3" />
            </g>
          ))}
        </g>
      )}
      {home.includes('stars') && (
        <g>
          <path d="M0 1Q130 57 278 1Q435 57 560 1" fill="none" stroke="#804c32" strokeWidth="2" />
          {[40, 91, 153, 215, 340, 400, 458, 517].map((x, i) => (
            <path
              key={i}
              transform={`translate(${x} ${[26, 38, 42, 31, 32, 42, 38, 27][i]})`}
              d="M0 -12L4 -3L13 0L5 4L6 13L0 8L-8 12L-6 3L-13 -3L-4 -4Z"
              fill="#fff296"
              stroke="#d99146"
              strokeWidth="2"
            />
          ))}
        </g>
      )}
      {home.includes('lamp') && (
        <g>
          <path
            d="M487 90V200M460 202H514"
            stroke="#945e46"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <circle cx="487" cy="102" r="16" fill="#fffad5" />
          <path d="M465 52H509L526 103H448Z" fill="#ec9057" stroke="#a85f36" strokeWidth="4" />
        </g>
      )}
      {home.includes('plant') && (
        <g>
          <path
            d="M72 190V151M72 175Q94 139 109 151Q101 174 72 175M72 166Q35 165 32 137Q60 128 72 166M72 161Q56 128 83 121Q97 141 72 161"
            stroke="#377653"
            strokeWidth="4"
            fill="#75b263"
          />
          <path d="M47 182H99L93 219H53Z" fill="#c96c51" />
          <rect x="43" y="181" width="60" height="11" rx="5" fill="#f68e60" />
        </g>
      )}
      {home.includes('rug') && (
        <g>
          <ellipse cx="280" cy="238" rx="172" ry="34" fill="#3c877d" />
          <ellipse
            cx="280"
            cy="238"
            rx="154"
            ry="27"
            fill="none"
            stroke="#a8dbb9"
            strokeWidth="4"
            strokeDasharray="11 5"
          />
        </g>
      )}
      {home.includes('sofa') && (
        <g fill="#eb7f63" stroke="#b05748" strokeWidth="4">
          <rect x="131" y="140" width="297" height="86" rx="29" />
          <rect x="138" y="187" width="280" height="36" rx="14" fill="#ffa989" />
          {[110, 402].map((x) => (
            <rect key={x} x={x} y="162" width="46" height="68" rx="18" />
          ))}
        </g>
      )}
      <ellipse cx="280" cy="233" rx="88" ry="12" opacity=".19" fill="#643e34" />
      <g transform="translate(280 230) scale(.95)">
        <Evolution total={total} />
        <Companion pet={pet} item={item} happy={!study} />
      </g>
      {study && (
        <g stroke="#845532" strokeWidth="3">
          <path
            d="M214 205Q246 192 280 212Q312 192 346 205L337 250Q310 239 280 253Q250 239 223 250Z"
            fill="#fffce4"
          />
          <path
            d="M280 212V253M230 215L270 221M230 224L267 230M290 220L330 214M290 230L330 224"
            stroke="#c48352"
          />
        </g>
      )}
    </svg>
  )
}
export function badges({ info, pet }: Ready) {
  return [
    [t('Hoa đầu tiên', 'First flower'), pet.total, 1],
    [t('Người làm vườn', 'Gardener'), pet.total, 20],
    [t('Trồng rừng', 'Forester'), info.trees, 3],
    [t('Đều đặn', 'Consistency'), info.habits.reduce((n, h) => n + h.checks.length, 0), 7],
    [t('Bạn tưới cây', 'Garden friends'), info.water, 1],
    [t('Nhà ấm', 'Cosy home'), info.home.length, 3],
  ] as const
}
export function House({ s }: { s: Ready }) {
  const { pet, busy, act } = s
  const current = level(pet.total)
  const stage = stages.filter(([n]) => n <= current).slice(-1)[0]
  return (
    <div className="studio-grid">
      <Island s={s} />
      <section className="studio-card">
        <h2>
          {t('Nhà của', 'Home of')} {pet.name}
        </h2>
        <RoomArt garden={pet} />
        <div className="studio-row">
          <strong>
            {stage[1]} · {t('Cấp', 'Level')} {current}
          </strong>
          <b>
            {pet.total} {t('hoa', 'flowers')}
          </b>
        </div>
        <div className="evolution">
          {stages.map(([n, label]) => (
            <span className={n <= current ? 'earned' : ''} key={n}>
              {n <= current ? '✓ ' : ''}
              {label}
              <small>
                {t('Cấp', 'Level')} {n}
              </small>
            </span>
          ))}
        </div>
        <h3>{t('Trang trí nhà', 'Decorate')}</h3>
        <div className="studio-tiles">
          {furniture.map(([id, label, Icon, min]) => {
            const on = pet.home.includes(id)
            return (
              <button
                key={id}
                disabled={busy || min > pet.total}
                aria-pressed={on}
                onClick={() =>
                  void act({
                    action: 'decorate',
                    home: on ? pet.home.filter((f) => f !== id) : [...pet.home, id],
                  })
                }
              >
                <Icon />
                {label}
                {min > pet.total ? (
                  <small>
                    <LockKeyhole />
                    {min}
                  </small>
                ) : on ? (
                  <Check />
                ) : null}
              </button>
            )
          })}
        </div>
      </section>
      <section className="studio-card">
        <h2>
          <Trophy />
          {t('Huy hiệu', 'Achievements')}
        </h2>
        {badges(s).map(([title, n, target]) => (
          <div key={title} className="award-line">
            <div className="studio-row">
              <b>{title}</b>
              <small>{n >= target ? '✓' : n + ' / ' + target}</small>
            </div>
            <progress value={Math.min(target, n)} max={target} />
          </div>
        ))}
        <p>
          {t(
            'Mỗi 5 hoa tăng một cấp. Thú cưng sẽ mọc cánh và đổi màu khi tiến hóa.',
            'Each 5 flowers adds a level. Your pet grows wings and changes colour as it evolves.',
          )}
        </p>
      </section>
    </div>
  )
}
