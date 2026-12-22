import { useEffect, useState, useRef } from 'react'
import { api, type Account } from './api'
import { AuthForm } from './AuthForm'
import { Planner } from './Planner'
import { Recovery } from './Recovery'
import './planner.css'

export default function App() {
  const [account, setAccount] = useState<Account | null>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const channel = useRef<BroadcastChannel | null>(null)
  useEffect(() => {
    let active = true
    if ('BroadcastChannel' in window) {
      channel.current = new BroadcastChannel('daylist-session')
      channel.current.onmessage = () => window.location.reload()
    }
    function expire() {
      setAccount(null)
      setMessage('Phiên đã hết hạn. Vui lòng đăng nhập lại.')
    }
    window.addEventListener('session-expired', expire)
    api
      .me()
      .then((user) => {
        if (active) setAccount(user)
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
    return () => {
      active = false
      channel.current?.close()
      window.removeEventListener('session-expired', expire)
    }
  }, [])

  function changeSession(user: Account | null) {
    setAccount(user)
    setMessage(user ? '' : 'Bạn đã đăng xuất.')
    channel.current?.postMessage('changed')
  }

  if (/^#(reset|verify)=/.test(location.hash)) return <Recovery />
  if (error)
    return (
      <main className="grid min-h-dvh place-content-center gap-4 p-8">
        <p role="alert">{error}</p>
        <button className="primary" onClick={() => window.location.reload()}>
          Thử lại
        </button>
      </main>
    )
  if (account === undefined)
    return (
      <p className="mt-24 text-center" role="status">
        Đang tải Daylist…
      </p>
    )
  if (!account) return <AuthForm onSuccess={changeSession} message={message} />
  return <Planner key={account.id} account={account} onLogout={() => changeSession(null)} />
}
