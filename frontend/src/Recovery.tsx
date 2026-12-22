import { useState } from 'react'
import { request } from './api'
import mark from './mark.svg'

export function Recovery() {
  const params = new URLSearchParams(location.hash.slice(1))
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
              setResult(
                verify ? 'Email đã được xác minh.' : 'Đã đặt lại mật khẩu. Hãy đăng nhập lại.',
              )
            } else {
              await request('/auth/forgot', 'POST', { email: data.get('email') })
              setResult(
                'Nếu email đã được xác minh, bạn sẽ nhận được liên kết có hiệu lực trong 20 phút.',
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
            ? 'Đã xử lý yêu cầu'
            : verify
              ? 'Xác minh email'
              : reset
                ? 'Đặt lại mật khẩu'
                : 'Quên mật khẩu?'}
        </h1>
        {result ? (
          <p role="status">{result}</p>
        ) : (
          <>
            {verify ? (
              <p>Chỉ xác nhận khi chính bạn đã yêu cầu liên kết email với Daylist.</p>
            ) : reset ? (
              <label>
                Mật khẩu mới
                <input
                  className="field"
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                />
              </label>
            ) : (
              <label>
                Email đã xác minh
                <input name="email" className="field" required type="email" />
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              {verify ? 'Xác nhận' : reset ? 'Lưu mật khẩu' : 'Gửi liên kết'}
            </button>
          </>
        )}
        <a href="/" className="text-center text-sm font-semibold text-pine">
          Quay lại Daylist
        </a>
      </form>
    </main>
  )
}
