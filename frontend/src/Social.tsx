import { useEffect, useState } from 'react'
import { Droplets, Users } from 'lucide-react'
import { request } from './api'
import { Meadow } from './GardenArt'
import { RoomArt } from './Home'
import { t } from './locale'
import { clock, type Habitat, type Ready } from './studio'

type Group = {
  name: string
  trees: number
  flowers: number
  people: { username: string; end: string | null; minutes: number }[]
}
export function Room({ s, id }: { s: Ready; id: string }) {
  const [data, set] = useState<Group>()
  const [edit, rename] = useState('')
  const team = s.teams.find((g) => g.id === id)
  useEffect(() => {
    let current = true
    function load() {
      request<Group>('/studio/rooms/' + id)
        .then((r) => {
          if (current) set(r)
        })
        .catch(() => {
          if (current) set(undefined)
        })
    }
    load()
    const timer = setInterval(load, 15000)
    return () => {
      current = false
      clearInterval(timer)
    }
  }, [id, s.info])
  if (!team || !data) return null
  const points = data.trees + data.flowers
  return (
    <section className="studio-card">
      <h2>
        <Users />
        {team.name}
      </h2>
      <div className="group-scene">
        <Meadow
          pet="bunny"
          item={points >= 10 ? 'crown' : points >= 3 ? 'daisy' : 'leaf'}
          dark={false}
          total={points}
        />
      </div>
      <div className="studio-row">
        <strong>{data.name}</strong>
        <span>
          {data.trees} {t('cây', 'trees')} · {data.flowers} {t('hoa', 'flowers')}
        </span>
      </div>
      <p>
        {t(
          'Việc nhóm và phiên tập trung chung giúp thú cưng lớn lên.',
          'Team tasks and group focus sessions grow your shared pet.',
        )}
      </p>
      {team.role === 'admin' && (
        <form
          className="studio-actions"
          onSubmit={async (e) => {
            e.preventDefault()
            if (await s.act({ action: 'rename', room: id, name: edit })) rename('')
          }}
        >
          <input
            className="field"
            aria-label={t('Tên thú cưng chung', 'Shared pet name')}
            maxLength={20}
            placeholder={t('Đặt tên mới', 'New name')}
            required
            value={edit}
            onChange={(e) => rename(e.target.value)}
          />
          <button disabled={s.busy || !edit.trim()} className="secondary">
            {t('Đổi tên', 'Rename')}
          </button>
        </form>
      )}
      <h3>
        {t('Đang trong phòng', 'In the room')} · {data.people.length}
      </h3>
      {data.people.map((p) => (
        <div className="studio-row" key={p.username}>
          <b>@{p.username}</b>
          <span>{p.end ? clock(Date.parse(p.end) - s.serverTime) : t('Tạm dừng', 'Paused')}</span>
        </div>
      ))}
    </section>
  )
}

function Visit({ s, id }: { s: Ready; id: string }) {
  const [garden, set] = useState<Habitat>()
  const friend = s.info.friends.find((f) => f.id === id && f.status === 'friend')
  useEffect(() => {
    let active = true
    if (friend)
      request<Habitat>('/studio/friends/' + id)
        .then((data) => {
          if (active) set(data)
        })
        .catch(() => {
          if (active) set(undefined)
        })
    return () => {
      active = false
    }
  }, [friend, id])
  if (!friend || !garden) return null
  return (
    <section className="studio-card">
      <h2>
        {t('Vườn của', 'Garden of')} @{friend.username}
      </h2>
      <div className="group-scene">
        <Meadow {...garden} dark={false} />
      </div>
      <div className="studio-row">
        <strong>
          {garden.name} · {garden.total} {t('hoa', 'flowers')}
        </strong>
        <button
          className="secondary"
          disabled={s.busy || friend.watered}
          onClick={() =>
            void s.act({ action: 'water', id }, t('Đã gửi một giọt nước!', 'Water delivered!'))
          }
        >
          <Droplets />
          {friend.watered ? t('Đã tưới', 'Watered') : t('Tưới cây', 'Water')}
        </button>
      </div>
      <h3>{t('Ghé thăm nhà', 'Visit home')}</h3>
      <RoomArt garden={garden} />
    </section>
  )
}
export function Social({ s }: { s: Ready }) {
  const [username, edit] = useState('')
  const [visit, open] = useState('')
  const [group, choose] = useState('')
  const accepted = s.info.friends.filter((f) => f.status === 'friend')
  const target = accepted.some((f) => f.id === visit) ? visit : accepted[0]?.id
  const room = s.teams.find((g) => g.id === group)?.id || s.teams[0]?.id
  return (
    <div className="studio-grid">
      <div className="studio-stack">
        <section className="studio-card">
          <h2>{t('Bạn bè', 'Friends')}</h2>
          <p>
            {t(
              'Chỉ bạn bè đã xác nhận mới xem được thú cưng, nhà và số hoa. Không chia sẻ danh sách việc.',
              'Only accepted friends see your pet, decor and flowers. Task lists stay private.',
            )}
          </p>
          <form
            className="studio-actions"
            onSubmit={async (e) => {
              e.preventDefault()
              if (await s.act({ action: 'invite', username: username.trim().replace(/^@/, '') }))
                edit('')
            }}
          >
            <input
              className="field"
              aria-label={t('Tên bạn bè', 'Friend username')}
              placeholder="@username"
              required
              maxLength={33}
              value={username}
              onChange={(e) => edit(e.target.value)}
            />
            <button className="primary" disabled={s.busy || !username.trim()}>
              {t('Kết bạn', 'Invite')}
            </button>
          </form>
          {s.info.friends.map((f) => (
            <div className="friend-row" key={f.id}>
              <strong>@{f.username}</strong>
              {f.status === 'friend' ? (
                <button
                  className="secondary"
                  aria-pressed={target === f.id}
                  onClick={() => open(f.id)}
                >
                  {t('Thăm vườn', 'Visit')}
                </button>
              ) : f.status === 'incoming' ? (
                <button
                  className="secondary"
                  disabled={s.busy}
                  onClick={() => void s.act({ action: 'accept', id: f.id })}
                >
                  {t('Đồng ý', 'Accept')}
                </button>
              ) : (
                <small>{t('Đã mời', 'Pending')}</small>
              )}
              <button
                className="link-btn"
                disabled={s.busy}
                onClick={() => {
                  if (f.status !== 'friend' || confirm(t('Hủy kết bạn?', 'Remove friend?')))
                    void s.act({ action: 'remove', id: f.id })
                }}
              >
                {f.status === 'friend'
                  ? t('Hủy kết bạn', 'Remove')
                  : f.status === 'sent'
                    ? t('Thu hồi', 'Withdraw')
                    : t('Từ chối', 'Decline')}
              </button>
            </div>
          ))}
          <p>
            {t('Lượt bạn bè đã tưới cho bạn', 'Water drops received')} · {s.info.water}
          </p>
        </section>
        <section className="studio-card">
          <h2>{t('Thú cưng chung', 'Shared pet')}</h2>
          {room ? (
            <>
              <select
                value={room}
                aria-label={t('Nhóm của tôi', 'My team')}
                onChange={(e) => choose(e.target.value)}
              >
                {s.teams.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <p>
                {t(
                  'Chọn nhóm này trong mục Tập trung để cùng trồng rừng.',
                  'Pick this team under Focus to grow trees together.',
                )}
              </p>
            </>
          ) : (
            <p>
              {t(
                'Tạo nhóm bằng nút thư mục bên cạnh tên không gian làm việc.',
                'Create a team with the folder button near the workspace selector.',
              )}
            </p>
          )}
        </section>
        {room && <Room s={s} id={room} key={room} />}
      </div>
      {target ? (
        <Visit s={s} id={target} key={target} />
      ) : (
        <section className="studio-card">
          <h2>{t('Vườn bạn bè', 'Friend gardens')}</h2>
          <div className="group-scene">
            <Meadow {...s.pet} dark={false} />
          </div>
          <p>
            {t(
              'Gửi lời mời bằng tên đăng nhập. Sau khi kết bạn, bạn có thể tưới vườn cho nhau mỗi ngày một lần (UTC).',
              'Send an invitation by username. Once accepted, you can water each other’s garden once a day (UTC).',
            )}
          </p>
        </section>
      )}
    </div>
  )
}
