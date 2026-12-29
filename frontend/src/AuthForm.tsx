import { t as word, switchLanguage } from './locale'
import { Turnstile } from '@marsidev/react-turnstile'
import { useEffect, useState, type FormEvent } from 'react'
import { api, endpoint, type Account, type Options } from './api'
import { Recovery } from './Recovery'
import landscape from './landscape.svg'
import mark from './mark.svg'

type Props = { onSuccess: (account: Account) => void; message: string }

export function AuthForm({ onSuccess, message }: Props) {
  const [signup, setSignup] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [google, setGoogle] = useState(false)
  const [code, setCode] = useState('')
  const [mfa, enableMfa] = useState(false)
  const [site, setSite] = useState<string | null>(null)
  const [challenge, setChallenge] = useState('')
  const [serial, reset] = useState(0)
  const [forgot, setForgot] = useState(false)
  const [options, setOptions] = useState<Options>()
  useEffect(() => {
    void api
      .options()
      .then((o) => {
        setOptions(o)
        setGoogle(o.google)
        enableMfa(o.mfa)
        setSite(o.turnstile)
      })
      .catch(() => {})
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      onSuccess(
        await api.auth(signup ? 'register' : 'login', {
          username,
          password,
          code: signup ? '' : code.trim(),
          challenge,
        }),
      )
    } catch (err) {
      setChallenge('')
      reset((v) => v + 1)
      setError(
        err instanceof Error ? err.message : word('Không thể kết nối.', 'Connection unavailable.'),
      )
    } finally {
      setBusy(false)
    }
  }

  const inputClass =
    'h-12 w-full rounded-xl border border-[#cdded8] bg-white px-4 text-base placeholder:text-[#708781] focus:border-pine'

  if (forgot) return <Recovery options={options} />
  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(ellipse_at_top,#def1e8,transparent_68%)] px-4 py-8">
      <section className="panel w-full max-w-[456px] shadow-[0_24px_72px_-38px_#28574770]">
        <header className="relative flex h-32 items-start gap-2 overflow-hidden bg-[#daefe5] p-6 sm:h-36 sm:p-8">
          <img
            className="absolute inset-y-0 right-0 h-full w-[580px] max-w-none"
            src={landscape}
            alt=""
          />
          <img className="relative" src={mark} alt="" width="32" height="32" />
          <span className="relative text-2xl font-bold tracking-tight">Daylist</span>
          <button
            className="relative ml-auto rounded-full bg-white/85 px-3 py-2 text-xs font-semibold text-pine"
            type="button"
            onClick={switchLanguage}
          >
            {word('English', 'Tiếng Việt')}
          </button>
        </header>
        <form onSubmit={submit} className="p-6 sm:p-9">
          <h1 className="text-[26px] font-bold tracking-tight">
            {signup ? word('Tạo tài khoản', 'Create account') : word('Đăng nhập', 'Sign in')}
          </h1>
          <p className="mt-1.5 text-sm leading-6 text-muted">
            {signup
              ? word(
                  'Tạo danh sách riêng và bắt đầu lên kế hoạch.',
                  'Create your own list and start planning.',
                )
              : word('Tiếp tục với danh sách công việc của bạn.', 'Pick up where you left off.')}
          </p>
          {!signup && message && !error && (
            <p role="status" className="mt-4 text-sm text-pine">
              {message}
            </p>
          )}
          <fieldset disabled={busy} className="mt-6 space-y-5">
            <div>
              <label htmlFor="username" className="mb-2 block text-sm font-semibold">
                {word('Tên đăng nhập', 'Username')}
              </label>
              <input
                id="username"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                className={inputClass}
                required
                maxLength={32}
                value={username}
                placeholder={word('Ví dụ: minh_anh', 'e.g. minh_anh')}
                onChange={(e) => setUsername(e.target.value)}
              />
              {signup && (
                <p className="mt-2 text-xs text-muted">
                  {word(
                    '3–32 ký tự, dùng chữ không dấu, số hoặc . _ -',
                    '3–32 characters. Use letters without accents, digits or . _ -',
                  )}
                </p>
              )}
            </div>
            <div>
              <div className="mb-2 flex justify-between text-sm font-semibold">
                <label htmlFor="password">{word('Mật khẩu', 'Password')}</label>
                {!signup && (
                  <button className="text-pine" type="button" onClick={() => setForgot(true)}>
                    {word('Quên mật khẩu?', 'Forgot password?')}
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  required
                  type={visible ? 'text' : 'password'}
                  autoComplete={signup ? 'new-password' : 'current-password'}
                  value={password}
                  className={inputClass + ' pr-14'}
                  placeholder={
                    signup
                      ? word('Ít nhất 8 ký tự', 'At least 8 characters')
                      : word('Nhập mật khẩu', 'Enter your password')
                  }
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="icon-btn absolute top-1 right-1"
                  aria-label={
                    visible
                      ? word('Ẩn mật khẩu', 'Hide password')
                      : word('Hiện mật khẩu', 'Show password')
                  }
                  onClick={() => setVisible(!visible)}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    aria-hidden="true"
                  >
                    <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                    {visible && <path d="M3 3L21 21" />}
                  </svg>
                </button>
              </div>
            </div>
            {!signup && mfa && (
              <label className="block text-sm font-semibold">
                {word('Mã xác thực nếu đã bật 2FA', 'Verification code if 2FA is enabled')}
                <input
                  className={inputClass + ' mt-2'}
                  autoComplete="one-time-code"
                  maxLength={32}
                  placeholder={word('6 số hoặc mã khôi phục', '6 digits or recovery code')}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </label>
            )}
            {site && (
              <Turnstile
                key={String(signup) + serial}
                siteKey={site}
                options={{ action: signup ? 'register' : 'login', size: 'flexible' }}
                onSuccess={setChallenge}
                onExpire={() => setChallenge('')}
                onError={() => setChallenge('')}
              />
            )}
            {error && (
              <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
                {error}
              </p>
            )}
            <button
              disabled={!!site && !challenge}
              className="primary mt-6 w-full disabled:opacity-60"
              type="submit"
            >
              {busy
                ? word('Đang xử lý…', 'Working…')
                : signup
                  ? word('Đăng ký', 'Sign up')
                  : word('Đăng nhập', 'Sign in')}
            </button>
            {google && (
              <a
                href={endpoint + '/auth/google'}
                className="flex h-12 items-center justify-center rounded-xl border border-line text-sm font-semibold"
              >
                {word('Tiếp tục với Google', 'Continue with Google')}
              </a>
            )}
            <p className="text-center text-sm text-muted">
              {signup
                ? word('Đã có tài khoản?', 'Have an account?')
                : word('Chưa có tài khoản?', 'New here?')}{' '}
              <button
                type="button"
                className="font-bold text-pine hover:underline"
                onClick={() => {
                  setCode('')
                  setChallenge('')
                  setSignup(!signup)
                  setPassword('')
                  setVisible(false)
                  setError('')
                }}
              >
                {signup ? word('Đăng nhập', 'Sign in') : word('Tạo tài khoản', 'Create account')}
              </button>
            </p>
          </fieldset>
        </form>
      </section>
    </main>
  )
}
