import { t as word } from './locale'
import { useId } from 'react'

export const pets = {
  cat: word('Mèo', 'Cat'),
  bunny: word('Thỏ', 'Rabbit'),
  pup: word('Cún', 'Puppy'),
}
export const accessories = {
  leaf: word('Mầm non', 'Sprout'),
  scarf: word('Khăn len', 'Scarf'),
  daisy: word('Cúc trắng', 'Daisy'),
  explorer: word('Mũ cói', 'Straw hat'),
  crown: word('Vương miện', 'Crown'),
  wizard: word('Mũ sao', 'Star hat'),
}
export type Pet = keyof typeof pets
export type Item = keyof typeof accessories
export type Outfit = { name: string; pet: Pet; item: Item }

const ink = '#593830'
export function Flower({ color = '#fffdf0' }: { color?: string }) {
  return (
    <g>
      {Array.from({ length: 7 }, (_, i) => (
        <ellipse
          key={i}
          cy="-6"
          rx="3.5"
          ry="5.7"
          transform={`rotate(${(i * 360) / 7})`}
          fill={color}
        />
      ))}
      <circle r="4.5" fill="#ffbb36" />
      <circle cx="-1" cy="-1" r="2" fill="#ffdf70" />
    </g>
  )
}

function Wear({ item }: { item: Item }) {
  switch (item) {
    case 'leaf':
      return (
        <g stroke="#285744" strokeWidth="3" strokeLinecap="round">
          <path d="M0 4Q-2 -8 4 -18" fill="none" />
          <path d="M2 -13Q5 -32 28 -30Q24 -10 2 -13" fill="#84cd63" />
          <path d="M0 -7Q-17 -2 -22 -20Q-3 -23 0 -7" fill="#bdeb79" />
        </g>
      )
    case 'scarf':
      return (
        <g stroke="#973e31" strokeWidth="3" strokeLinejoin="round">
          <path d="M17 1L33 30L51 19L31 -6Z" fill="#e84f42" />
          <path d="M-42 -7Q-3 6 42 -7Q51 -5 45 7Q7 26 -45 7Q-50 -3 -42 -7Z" fill="#fc6851" />
          <path d="M-32 0Q-3 11 34 0M31 23L45 14" stroke="#ffaf72" fill="none" />
        </g>
      )
    case 'daisy':
      return (
        <g transform="scale(2.25)" stroke="none">
          <circle r="11.7" fill="#d6a350" />
          <Flower />
        </g>
      )
    case 'explorer':
      return (
        <g stroke={ink} strokeWidth="3.5">
          <path d="M-39 -1L-33 -22Q-28 -40 0 -37Q26 -40 32 -22L39 -1" fill="#f6be62" />
          <path d="M-36 -14Q0 -9 36 -14L38 -2H-38Z" fill="#ef7052" />
          <ellipse rx="59" ry="9" fill="#ffda87" />
          <path d="M-18 -27L-23 -18M-5 -28L-10 -18M10 -28L6 -18" stroke="#d79941" strokeWidth="3" />
        </g>
      )
    case 'crown':
      return (
        <g stroke="#995219" strokeWidth="3.2" strokeLinejoin="round">
          <path d="M-29 0L-38 -34L-15 -20L0 -43L15 -20L38 -34L29 0Q0 6 -29 0Z" fill="#ffcf3e" />
          <path d="M0 -23L7 -14L0 -6L-7 -14Z" fill="#ff7666" />
          {[-1, 0, 1].map((i) => (
            <circle key={i} cx={i * 38} cy={i ? -34 : -43} r="5" fill="#ffe783" />
          ))}
        </g>
      )
    case 'wizard':
      return (
        <g stroke={ink} strokeWidth="3.2" strokeLinejoin="round">
          <path d="M-36 0Q-21 -61 21 -55L12 -39L37 0" fill="#6650af" />
          <ellipse rx="52" ry="9" fill="#8873db" />
          <path
            d="M0 -40L4 -31L13 -28L4 -25L0 -16L-4 -25L-13 -28L-4 -31Z"
            fill="#ffdc78"
            stroke="none"
          />
        </g>
      )
  }
}

export function Trinket({ item }: { item: Item }) {
  return (
    <svg viewBox="-63 -67 126 94" aria-hidden="true">
      <g
        transform={
          item === 'scarf'
            ? 'translate(0 -27)'
            : item === 'daisy'
              ? 'translate(0 -20) scale(1.4)'
              : item === 'leaf'
                ? 'scale(1.7)'
                : ''
        }
      >
        <Wear item={item} />
      </g>
    </svg>
  )
}

export function Companion({ pet, item, happy }: { pet: Pet; item: Item; happy: boolean }) {
  const bunny = pet === 'bunny',
    cat = pet === 'cat'
  const fur = cat ? '#ffb35f' : bunny ? '#fffbf0' : '#edaf6f'
  const patch = cat ? '#ed8046' : bunny ? '#f7c6bd' : '#a05a38'
  const cream = '#fff5db'
  return (
    <g stroke={ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      <g className="pet-tail">
        {bunny ? (
          <circle cx="46" cy="-27" r="16" fill="white" />
        ) : (
          <>
            <path d="M32 -20Q80 -12 77 -55Q76 -67 85 -67" fill="none" strokeWidth="23" />
            <path
              d="M32 -20Q80 -12 77 -55Q76 -67 85 -67"
              fill="none"
              strokeWidth="15"
              stroke={fur}
            />
            <path d="M77 -55Q76 -67 85 -67" fill="none" strokeWidth="15" stroke={cream} />
            <path d="M56 -16L51 -28M73 -27L62 -35" stroke={patch} strokeWidth="6" />
          </>
        )}
      </g>
      <path d="M-33 -75Q-65 -26 -36 -6Q0 5 36 -6Q63 -25 33 -75Z" fill={fur} />
      <ellipse cy="-29" rx="25" ry="23" fill={cream} stroke="none" />
      {[-1, 1].map((s) => (
        <g key={s} transform={`scale(${s} 1)`}>
          <path d="M15 -30Q8 2 27 -1Q45 0 37 -27" fill={cream} />
          <path d="M27 -2V-9" strokeWidth="2.3" />
        </g>
      ))}
      {item === 'scarf' && (
        <g transform="translate(0 -53)">
          <Wear item={item} />
        </g>
      )}
      <g className="pet-head">
        {bunny &&
          [-1, 1].map((s) => (
            <g key={s} transform={`translate(${s * 30} -148) rotate(${s * 17})`}>
              <ellipse rx="16" ry="45" fill={fur} />
              <ellipse rx="8" ry="34" fill="#ffaead" stroke="none" />
            </g>
          ))}
        <path
          fill={fur}
          d={
            cat
              ? 'M-58 -111Q-64 -161 -49 -151L-22 -132Q0 -138 22 -132L49 -151Q64 -161 58 -111Q90 -45 0 -47Q-90 -45 -58 -111Z'
              : 'M-64 -90Q-63 -135 0 -135Q63 -135 64 -90Q72 -47 0 -47Q-72 -47 -64 -90Z'
          }
        />
        {cat && (
          <>
            <path
              d="M-51 -121L-50 -141L-32 -127M51 -121L50 -141L32 -127"
              fill="#ff8c83"
              stroke="none"
            />
            <path
              d="M-18 -131L-16 -120M0 -131V-116M18 -131L16 -120"
              stroke={patch}
              strokeWidth="7"
            />
          </>
        )}
        {!cat && !bunny && (
          <>
            <path
              d="M-35 -124Q-74 -140 -76 -86Q-71 -63 -55 -83Z M35 -124Q74 -140 76 -86Q71 -63 55 -83Z"
              fill={patch}
            />
            <ellipse cx="-26" cy="-94" rx="19" ry="23" fill={patch} stroke="none" />
          </>
        )}
        <path
          d="M-51 -65Q-42 -88 -19 -79Q0 -90 19 -79Q42 -88 51 -65Q36 -49 0 -49Q-36 -49 -51 -65"
          stroke="none"
          fill={bunny ? 'white' : cream}
        />
        {[-1, 1].map((s) => (
          <g key={s} transform={`scale(${s} 1)`}>
            {cat && <path d="M53 -82L70 -86M53 -76L68 -74" strokeWidth="2.7" />}
            <ellipse cx="40" cy="-79" rx="10" ry="5.5" stroke="none" fill="#f88f7b" />
            {happy ? (
              <path d="M16 -90Q24 -102 32 -90" fill="none" strokeWidth="5" />
            ) : (
              <g className="pet-eye" stroke="none">
                <ellipse cx="25" cy="-92" rx="6.8" ry="8.7" fill="#382326" />
                <circle cx="23" cy="-96" r="2.7" fill="white" />
              </g>
            )}
          </g>
        ))}
        {happy && <path d="M-9 -72Q0 -48 9 -72Z" fill="#fd817b" strokeWidth="3" />}
        <path d="M-13 -76Q-8 -66 0 -76Q8 -66 13 -76M0 -77V-81" fill="none" strokeWidth="3.4" />
        <path d="M-5 -83Q0 -86 5 -83L0 -79Z" fill={ink} strokeWidth="2" />
        {item !== 'scarf' && (
          <g
            transform={
              item === 'daisy'
                ? 'translate(39 -123) rotate(9) scale(.77)'
                : item === 'wizard'
                  ? 'translate(0 -126) rotate(-9)'
                  : 'translate(0 -131)'
            }
          >
            <Wear item={item} />
          </g>
        )}
      </g>
    </g>
  )
}

function Pine({ x, y, size, shade }: { x: number; y: number; size: number; shade: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M0 0V-37" stroke="#875637" strokeWidth="7" />
      <path
        d="M0 -105L-24 -61H-16L-33 -37H-22L-39 -13Q0 -1 39 -13L22 -37H33L16 -61H24Z"
        fill={shade}
      />
      <path d="M0 -105V-8L-39 -13L-22 -37H-33L-16 -61H-24Z" fill="#143c46" opacity=".13" />
    </g>
  )
}

export function Meadow({
  pet,
  item,
  total,
  dark,
  happy = false,
}: Omit<Outfit, 'name'> & { total: number; dark: boolean; happy?: boolean }) {
  const id = useId().replace(/[^a-z0-9]/gi, '')
  const sky = dark ? ['#253562', '#a08bb8', '#f9ba97'] : ['#9ddfef', '#f2f7d7', '#fff4be']
  const greens = dark
    ? ['#6f759b', '#465d86', '#295572', '#437d79', '#265959']
    : ['#9dd3bc', '#75b99f', '#388674', '#a9d66a', '#66b66b']
  const scale = 0.79 + Math.min(4, Math.floor(total / 5)) * 0.02
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 600 248"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="meadow"
    >
      <defs>
        <linearGradient id={id + 'sky'} x2="0%" y2="100%">
          {sky.map((c, i) => (
            <stop key={i} offset={i * 0.46} stopColor={c} />
          ))}
        </linearGradient>
        <linearGradient id={id + 'grass'} x2="0%" y2="100%">
          <stop stopColor={greens[3]} />
          <stop offset="100%" stopColor={greens[4]} />
        </linearGradient>
      </defs>
      <rect width="600" height="248" fill={`url(#${id}sky)`} />
      <circle cx="438" cy="53" r="42" fill="#fffbce" opacity=".3" />
      <circle cx="438" cy="53" r="32" fill={dark ? '#fff6cd' : '#ffcf61'} />
      {dark ? (
        <g fill="#fff4be">
          {[39, 128, 171, 224, 363, 388, 490, 521, 560].map((x, i) => (
            <path
              key={x}
              transform={`translate(${x} ${16 + ((i * 37) % 61)})`}
              d="M0 -5L1 0L5 1L1 2L0 7L-1 2L-5 1L-1 0Z"
            />
          ))}
        </g>
      ) : (
        <g fill="#fffff0" opacity=".88">
          <path d="M46 65Q50 47 70 51Q95 11 119 49Q151 44 158 65Z" />
          <path d="M363 74Q373 59 389 64Q401 37 420 64Q444 57 452 74Z" />
          <path d="M490 36Q496 22 513 26Q527 3 545 27Q565 23 570 36Z" />
        </g>
      )}
      <path
        d="M0 133L88 73L131 103L174 67L286 133L392 84L443 114L521 56L600 104V248H0Z"
        fill={greens[0]}
      />
      <path d="M0 150Q115 75 228 133T452 118Q524 74 600 101V248H0Z" fill={greens[1]} />
      {[34, 70, 120, 165, 206, 393, 423, 525, 558, 588].map((x, i) => (
        <Pine
          key={x}
          x={x}
          y={154 + (i % 3) * 7}
          size={0.39 + ((i * 37) % 6) * 0.084}
          shade={greens[2]}
        />
      ))}
      <path d="M0 129Q174 172 340 151T600 134V248H0Z" fill={`url(#${id}grass)`} />
      <path
        d="M470 148Q513 150 470 162Q398 186 496 206L600 236V248H409Q334 192 451 162Q480 151 459 148"
        fill={dark ? '#c19482' : '#ffe399'}
      />
      <g transform="translate(470 143)" stroke="#7e5039" strokeLinejoin="round" strokeWidth="2.5">
        <path d="M-33 -18V4H31V-18L0 -52Z" fill="#fff0c1" />
        <path d="M14 -41V-55H24V-30M-41 -19L0 -59L41 -19L32 -16L0 -46L-33 -16Z" fill="#e87449" />
        <path d="M-7 4V-9A7 7 0 0 1 7 -9V4" fill="#ac633b" />
        {[-20, 20].map((x) => (
          <rect
            key={x}
            x={x - 5}
            y="-15"
            width="10"
            height="10"
            fill={dark ? '#ffd457' : '#96d3dd'}
          />
        ))}
        <circle cy="-30" r="6" fill="#ffe078" />
      </g>
      <g stroke={dark ? '#c39576' : '#fff2cd'} strokeLinecap="round">
        <path d="M46 149L219 164M46 161L219 176" strokeWidth="5" />
        {[69, 96, 123, 150, 177, 204].map((x, i) => (
          <path key={x} d={`M${x} ${141 + i * 2.5}v34`} strokeWidth="9" />
        ))}
      </g>
      <Pine x={559} y={195} size={1.43} shade={dark ? '#1d4c56' : '#236957'} />
      <Pine x={34} y={183} size={1.29} shade={greens[2]} />
      <path d="M0 183Q120 154 267 232Q357 249 472 214T600 189V248H0Z" fill={greens[4]} />
      {Array.from({ length: 45 }, (_, i) => {
        const x = (i * 103) % 600,
          y = 165 + ((i * 41) % 80)
        return (
          <path
            key={i}
            transform={`translate(${x} ${y})`}
            d="M-4 -2L-1 2L1 -4M4 1L7 -2"
            stroke={i % 3 ? '#388358' : '#e7eeaa'}
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity=".54"
            fill="none"
          />
        )
      })}
      {[
        [43, 204],
        [104, 222],
        [162, 199],
        [535, 187],
        [583, 228],
        [198, 230],
        [387, 207],
        [421, 228],
        [146, 236],
        [365, 176],
        [231, 191],
        [482, 225],
        [54, 241],
        [206, 164],
        [517, 211],
      ]
        .slice(0, 5 + Math.min(total, 10))
        .map(([x, y], i) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${0.62 + (i % 4) * 0.14})`}>
            <path
              d="M0 0V19M0 17Q-10 6 -15 10Q-10 18 0 17"
              stroke="#38835b"
              strokeWidth="3"
              fill="#5aa85c"
            />
            <Flower color={['#fffceb', '#ff8b88', '#ffe063'][i % 3]} />
          </g>
        ))}
      {total >= 3 && (
        <g
          className="garden-fly"
          transform="translate(204 85) rotate(-22)"
          fill="#ff956a"
          stroke="#934c37"
          strokeWidth="1.6"
        >
          <path d="M0 0C-24 -34 -25 2 -11 1C-24 13 -4 18 0 0C4 18 24 13 11 1C25 2 24 -34 0 0Z" />
          <path d="M0 6V-7L4 -13M0 -7L-4 -13" fill="none" />
        </g>
      )}
      <ellipse cx="304" cy="185" rx="73" ry="11" fill="#194630" opacity=".22" />
      <g transform={`translate(300 184) scale(${scale})`}>
        <g className={happy ? 'pet-bounce' : ''}>
          <Evolution total={total} />
          <Companion pet={pet} item={item} happy={happy} />
        </g>
      </g>
      {happy && (
        <g fill="#ff6968" stroke="#fffbee" strokeWidth="2" className="pet-love">
          <path d="M378 96C335 69 371 53 378 71C385 53 421 69 378 96Z" />
          <path d="M227 70C201 55 222 44 227 55C232 44 253 55 227 70Z" />
        </g>
      )}
    </svg>
  )
}

export function Evolution({ total }: { total: number }) {
  if (total < 20) return null
  return (
    <g>
      {total >= 45 &&
        [-1, 1].map((side) => (
          <g key={side} transform={`scale(${side} 1)`}>
            <path
              d="M39 -30Q42 -87 113 -102Q121 -73 98 -60Q115 -35 79 -33Q68 -11 39 -30"
              fill={total >= 95 ? '#efbeff' : '#fffcda'}
              stroke="#8a6883"
              strokeWidth="3"
            />
            <path
              d="M60 -41Q78 -63 103 -84M67 -37L94 -51"
              stroke="#d5918f"
              fill="none"
              strokeWidth="4"
            />
          </g>
        ))}
      {[-1, 1].map((side) => (
        <path
          key={side}
          transform={`translate(${side * 85} -118)`}
          d="M0 -15L4 -4L15 0L4 4L0 15L-4 4L-15 0L-4 -4Z"
          fill={total >= 95 ? '#8df2fc' : '#ffe04d'}
          stroke="#b37532"
          strokeWidth="2"
        />
      ))}
      {total >= 145 && (
        <ellipse
          cy="-133"
          rx="94"
          ry="29"
          stroke={total >= 245 ? '#80eaff' : '#fff989'}
          strokeWidth="6"
          fill="none"
        />
      )}
    </g>
  )
}
