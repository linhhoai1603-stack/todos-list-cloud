import { t as word } from './locale'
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
        {word('Xác thực hai bước ·', 'Two-factor authentication ·')}{' '}
        {active ? word('Đang bật', 'Enabled') : word('Đang tắt', 'Disabled')}
      </summary>
      {recovery ? (
        <div className="flow mt-3">
          <p>
            {word(
              'Lưu mã khôi phục ở nơi an toàn. Mã chỉ hiện lần này, dùng được một lần thay mã 6 số.',
              'Store this one-time recovery code safely. You can use it once instead of a six-digit code.',
            )}
          </p>
          <code className="break-all select-all">{recovery}</code>
          <button className="secondary" onClick={() => show('')}>
            {word('Đã lưu mã', 'I saved the code')}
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
            {word('Mật khẩu hiện tại', 'Current password')}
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
              <p>
                {word(
                  'Nhập khóa này vào ứng dụng xác thực theo thời gian. Xác nhận trong 10 phút.',
                  'Enter this key in your authenticator app and confirm within 10 minutes.',
                )}
              </p>
              <code className="break-all select-all">{secret}</code>
            </>
          )}
          {(secret || active) && (
            <label>
              {word('Mã xác thực', 'Verification code')}
              <input
                className="field"
                required
                autoComplete="one-time-code"
                maxLength={32}
                placeholder={word('Dùng mã mới chưa sử dụng', 'Use a fresh code')}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="secondary" disabled={pending}>
            {active
              ? word('Tắt xác thực hai bước', 'Disable two-factor authentication')
              : secret
                ? word('Xác nhận bật', 'Confirm activation')
                : word('Tạo khóa xác thực', 'Set up authenticator')}
          </button>
        </form>
      )}
    </details>
  )
}
