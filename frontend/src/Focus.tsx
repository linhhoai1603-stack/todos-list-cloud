import { useEffect, useRef, useState } from 'react'
import { Play, Pause, Square, TreePine, Volume2 } from 'lucide-react'
import { clock, dateKey, type Ready } from './studio'
import { t } from './locale'
import { RoomArt } from './Home'
import { Room } from './Social'

// Synthesized locally, only after the listener chooses a sound.
function Sound() {
  const [sound, set] = useState('off')
  const [volume, adjust] = useState(0.15)
  const audio = useRef<AudioContext | undefined>(undefined)
  const gain = useRef<GainNode | undefined>(undefined)
  function stop() {
    if (audio.current) void audio.current.close()
    audio.current = undefined
  }
  useEffect(() => stop, [])
  function start(value: string) {
    stop()
    set(value)
    if (value === 'off') return
    const ctx = new AudioContext()
    audio.current = ctx
    const target = ctx.createGain()
    gain.current = target
    target.gain.value = volume
    target.connect(ctx.destination)
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 10, ctx.sampleRate)
    const channel = buffer.getChannelData(0)
    let pop = 0
    for (let i = 0; i < channel.length; i++) {
      if (value === 'fire') pop = Math.random() < 0.0008 ? 1 : pop * 0.98
      const wave =
        value === 'sea'
          ? 0.6 + 0.35 * Math.sin(((2 * Math.PI * i) / channel.length) * 2)
          : value === 'fire'
            ? 0.16 + pop
            : 0.45
      channel[i] = (Math.random() * 2 - 1) * wave
    }
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = value === 'rain' ? 3600 : value === 'sea' ? 700 : 2000
    source.connect(filter)
    filter.connect(target)
    source.start()
  }
  return (
    <div className="studio-row sounds">
      <Volume2 />
      <select
        aria-label={t('Âm thanh', 'Sound')}
        value={sound}
        onChange={(e) => start(e.target.value)}
      >
        <option value="off">{t('Yên tĩnh', 'Quiet')}</option>
        <option value="rain">{t('Mưa', 'Rain')}</option>
        <option value="sea">{t('Sóng biển', 'Waves')}</option>
        <option value="fire">{t('Lửa trại', 'Campfire')}</option>
      </select>
      <input
        aria-label={t('Âm lượng', 'Volume')}
        type="range"
        min="0"
        max=".5"
        step=".01"
        value={volume}
        onChange={(e) => {
          adjust(+e.target.value)
          if (gain.current) gain.current.gain.value = +e.target.value
        }}
      />
    </div>
  )
}

export function Focus({ s }: { s: Ready }) {
  const [minutes, pick] = useState(25)
  const [task, choose] = useState('')
  const [room, join] = useState('')
  const { active, act, pet, left, busy, info, teams } = s
  const currentRoom = active ? active.room : room
  const scope = teams.find((g) => g.id === currentRoom)?.id || ''
  const currentTask = active ? active.task : task
  const selected = s.todos.find((v) => v.id === currentTask && (active || !v.completed))?.id || ''
  useEffect(() => {
    if (room && !teams.some((g) => g.id === room)) join('')
    if (task && !s.todos.some((v) => v.id === task && !v.completed)) choose('')
  }, [teams, room, task, s.todos])
  const run = (action: string) =>
    void act(
      active
        ? { action, id: active.id }
        : { action, minutes, task: selected || null, room: scope || null },
      '',
      '/studio/focus',
    )
  const today = info.forest
    .filter((f) => dateKey(new Date(f.at)) === dateKey(new Date()))
    .reduce((n, f) => n + f.minutes, 0)
  const total = (active?.minutes || minutes) * 60000
  return (
    <div className="studio-grid">
      <section className="studio-card focus-desk">
        <h2>
          {t('Tập trung cùng', 'Focus with')} {pet.name}
        </h2>
        <RoomArt garden={pet} study={!!active && !active.paused} />
        <div role="timer" className="timer">
          {clock(active ? left : total)}
        </div>
        {active ? (
          <progress max={total} value={total - left} />
        ) : (
          <div className="study-times">
            {[15, 25, 45, 60].map((n) => (
              <button key={n} aria-pressed={n === minutes} onClick={() => pick(n)}>
                {n} {t('phút', 'min')}
              </button>
            ))}
          </div>
        )}
        <label>
          {t('Việc cá nhân', 'Personal task')}
          <select disabled={!!active} value={selected} onChange={(e) => choose(e.target.value)}>
            <option value="">{t('Tập trung tự do', 'Free focus')}</option>
            {s.todos
              .filter((v) => v.id === selected || !v.completed)
              .map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
          </select>
        </label>
        <label>
          {t('Phòng tập trung', 'Focus room')}
          <select value={scope} disabled={!!active} onChange={(e) => join(e.target.value)}>
            <option value="">{t('Riêng tư', 'Private')}</option>
            {teams.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        {scope && (
          <p>
            {t(
              'Nhóm chỉ thấy tên và đồng hồ của bạn.',
              'Only your name and timer are visible to the team.',
            )}
          </p>
        )}
        <div className="studio-actions">
          {!active ? (
            <button className="primary" disabled={busy} onClick={() => run('start')}>
              <Play />
              {t('Bắt đầu', 'Start')}
            </button>
          ) : (
            <>
              <button
                className="primary"
                disabled={busy}
                onClick={() => run(active.paused ? 'resume' : 'pause')}
              >
                {active.paused ? (
                  <>
                    <Play />
                    {t('Tiếp tục', 'Resume')}
                  </>
                ) : (
                  <>
                    <Pause />
                    {t('Tạm dừng', 'Pause')}
                  </>
                )}
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      t(
                        'Dừng phiên? Phiên chưa đủ giờ sẽ không trồng cây.',
                        'End early without growing a tree?',
                      ),
                    )
                  )
                    run('cancel')
                }}
              >
                <Square />
                {t('Dừng', 'Stop')}
              </button>
            </>
          )}
        </div>
        <Sound />
      </section>
      <div className="studio-stack">
        {scope && <Room key={scope} s={s} id={scope} />}
        <section className="studio-card">
          <h2>
            <TreePine />
            {t('Rừng tập trung', 'Focus forest')}
          </h2>
          <div className="studio-row">
            <strong>
              {today} {t('phút hôm nay', 'min today')}
            </strong>
            <span>
              {info.trees} {t('cây', 'trees')}
            </span>
          </div>
          <svg className="forest" viewBox="0 0 340 186" aria-hidden="true">
            <rect width="340" height="186" fill="#beebe0" />
            <circle cx="259" cy="41" r="24" fill="#ffdb84" />
            <path d="M0 98L66 31L130 85L186 54L340 115V186H0Z" fill="#7bbca8" />
            <path d="M0 70Q100 130 340 76V186H0" fill="#52987c" />
            <path d="M0 124Q106 72 340 112V186H0" fill="#a8ce7c" />
            {Array.from({ length: Math.min(info.trees, 30) }, (_, i) => (
              <g
                key={i}
                transform={`translate(${17 + (i % 10) * 33} ${103 + Math.floor(i / 10) * 34 + (i % 2) * 8})`}
              >
                <path d="M0 0V-23" stroke="#754531" strokeWidth="5" />
                <path
                  d="M0 -55L-13 -31H-8L-17 -16H-12L-20 -6H20L12 -16H17L8 -31H13Z"
                  fill={['#195d50', '#378451', '#146456'][i % 3]}
                />
              </g>
            ))}
          </svg>
          <p>
            {t(
              'Mỗi phiên trọn vẹn trồng một cây. Tranh hiển thị tối đa 30 cây. Sau mỗi phiên, hãy nghỉ khoảng 5 phút.',
              'Every full session plants a tree. The scene shows up to 30. Take a five-minute break after each session.',
            )}
          </p>
        </section>
      </div>
    </div>
  )
}
