import { t as word } from './locale'
import { useState } from 'react'
import { request, type Options } from './api'
import { MailDelivery } from './MailDelivery'
import mark from './mark.svg'

export function Recovery({
  fragment = '',
  options,
  onReset,
}: {
  fragment?: string
  options?: Options
  onReset?: () => void
}) {
  const params = new URLSearchParams(fragment.slice(1))
  const verify = params.get('verify')
  const reset = params.get('reset')
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <form
        className="panel grid w-full max-w-md gap-5 p-8"
        onSubmit={async (e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          setBusy(true)
          setError('')
          try {
            if (verify || reset) {
              await request('/auth/confirm', 'POST', {
                token: verify || reset,
                password: reset ? data.get('password') : undefined,
              })
              history.replaceState(null, '', '/')
              if (reset) onReset?.()
              else if ('BroadcastChannel' in window) {
                const channel = new BroadcastChannel('daylist-profile')
                channel.postMessage('changed')
                channel.close()
              }
              setResult(
                verify
                  ? word('Email đã được xác minh.', 'Email verified.')
                  : word(
                      'Đã đặt lại mật khẩu. Hãy đăng nhập lại.',
                      'Password changed. Please sign in again.',
                    ),
              )
            } else {
              await request('/auth/forgot', 'POST', { email: data.get('email') })
              setResult(
                word(
                  'Nếu đã xác minh email cho tài khoản dùng mật khẩu, hãy kiểm tra thư mới nhất. Liên kết có hiệu lực 20 phút. Có thể yêu cầu lại sau 1 phút.',
                  'For a verified password account, check the latest email. The link is valid for 20 minutes. You can request another after one minute.',
                ),
              )
            }
          } catch (err) {
            setError((err as Error).message)
          } finally {
            setBusy(false)
          }
        }}
      >
        <img width="40" src={mark} alt="Daylist" />
        <h1 className="text-xl font-bold">
          {result
            ? word('Đã xử lý yêu cầu', 'Request processed')
            : verify
              ? word('Xác minh email', 'Verify email')
              : reset
                ? word('Đặt lại mật khẩu', 'Reset password')
                : word('Quên mật khẩu?', 'Forgot password?')}
        </h1>
        {options && <MailDelivery options={options} />}
        {result ? (
          <p role="status">{result}</p>
        ) : (
          <>
            {verify ? (
              <p>
                {word(
                  'Chỉ xác nhận khi chính bạn đã yêu cầu liên kết email với Daylist.',
                  'Confirm only if you requested this email link.',
                )}
              </p>
            ) : reset ? (
              <label>
                {word('Mật khẩu mới', 'New password')}
                <input
                  className="field"
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                />
              </label>
            ) : (
              <label>
                {word('Email đã xác minh', 'Verified email')}
                <input name="email" className="field" required type="email" />
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy || options?.mail === false}>
              {verify
                ? word('Xác nhận', 'Confirm')
                : reset
                  ? word('Lưu mật khẩu', 'Save password')
                  : word('Gửi liên kết', 'Send link')}
            </button>
          </>
        )}
        <a href="/" className="text-center text-sm font-semibold text-pine">
          {word('Quay lại Daylist', 'Back to Daylist')}
        </a>
      </form>
    </main>
  )
}
