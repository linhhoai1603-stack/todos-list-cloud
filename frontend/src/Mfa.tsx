import { useState } from 'react'
import { request } from './api'

export function Mfa({ initial }: { initial: boolean }) {
  const [active, setActive] = useState(initial)
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [secret, setSecret] = useState('')
  const [recovery, show] = useState('')
  const [error, fail] = useState('')
  const [pending, busy] = useState(false)
  return (
    <details className="py-3">
      <summary className="cursor-pointer font-semibold">
        Xác thực hai bước · {active ? 'Đang bật' : 'Đang tắt'}
      </summary>
      {recovery ? (
        <div className="flow mt-3">
          <p>
            Lưu mã khôi phục ở nơi an toàn. Mã chỉ hiện lần này, dùng được một lần thay mã 6 số.
          </p>
          <code className="break-all select-all">{recovery}</code>
          <button className="secondary" onClick={() => show('')}>
            Đã lưu mã
          </button>
        </div>
      ) : (
        <form
          className="flow mt-3"
          onSubmit={async (e) => {
            e.preventDefault()
            const action = active ? 'disable' : secret ? 'enable' : 'start'
            fail('')
            busy(true)
            try {
              const result = await request<{ secret?: string; recovery?: string }>(
                '/profile/mfa',
                'POST',
                { action, password, code },
              )
              setSecret(result.secret || '')
              if (!result.secret) {
                setPassword('')
                setCode('')
                show(result.recovery || '')
                setActive(!!result.recovery)
              }
            } catch (e) {
              fail((e as Error).message)
            } finally {
              busy(false)
            }
          }}
        >
          <label>
            Mật khẩu hiện tại
            <input
              type="password"
              autoComplete="current-password"
              required
              className="field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {secret && (
            <>
              <p>Nhập khóa này vào ứng dụng xác thực theo thời gian. Xác nhận trong 10 phút.</p>
              <code className="break-all select-all">{secret}</code>
            </>
          )}
          {(secret || active) && (
            <label>
              Mã xác thực
              <input
                className="field"
                required
                autoComplete="one-time-code"
                maxLength={32}
                placeholder="Dùng mã mới chưa sử dụng"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="secondary" disabled={pending}>
            {active ? 'Tắt xác thực hai bước' : secret ? 'Xác nhận bật' : 'Tạo khóa xác thực'}
          </button>
        </form>
      )}
    </details>
  )
}
