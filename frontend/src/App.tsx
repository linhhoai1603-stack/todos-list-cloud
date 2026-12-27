import { t as word } from './locale'
import { useEffect, useState, useRef } from 'react'
import { api, type Account } from './api'
import { AuthForm } from './AuthForm'
import { Planner } from './Planner'
import { Recovery } from './Recovery'

import { Offline, remember, forgetOwner, useOffline } from './Offline'
import { t } from './locale'

export default function App() {
  const [account, setAccount] = useState<Account | null>()
  const [fragment, setFragment] = useState(location.hash)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const channel = useRef<BroadcastChannel | null>(null)
  const { offline, pending, retry } = useOffline(account)
  useEffect(() => {
    const update = () => setFragment(location.hash)
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  useEffect(() => {
    if (offline) return
    let active = true
    if ('BroadcastChannel' in window) {
      channel.current = new BroadcastChannel('daylist-session')
      channel.current.onmessage = () => window.location.reload()
    }
    function expire() {
      forgetOwner()
      setAccount(null)
      setMessage(
        word('Phiên đã hết hạn. Vui lòng đăng nhập lại.', 'Session expired. Please sign in again.'),
      )
    }
    window.addEventListener('session-expired', expire)
    api
      .me()
      .then((user) => {
        if (active) {
          remember(user)
          setError('')
          setAccount(user)
        }
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
    return () => {
      active = false
      channel.current?.close()
      window.removeEventListener('session-expired', expire)
    }
  }, [offline])

  function changeSession(user: Account | null) {
    remember(user)
    setAccount(user)
    setMessage(user ? '' : word('Bạn đã đăng xuất.', 'Signed out.'))
    channel.current?.postMessage('changed')
  }

  if (offline) return <Offline />
  if (/^#(reset|verify)=/.test(fragment))
    return (
      <Recovery
        key={fragment}
        fragment={fragment}
        onReset={() => channel.current?.postMessage('changed')}
      />
    )
  if (error)
    return (
      <main className="grid min-h-dvh place-content-center gap-4 p-8">
        <p role="alert">{error}</p>
        <button className="primary" onClick={() => window.location.reload()}>
          {word('Thử lại', 'Retry')}
        </button>
      </main>
    )
  if (account === undefined)
    return (
      <p className="mt-24 text-center" role="status">
        {word('Đang tải Daylist…', 'Loading Daylist…')}
      </p>
    )
  if (!account) return <AuthForm onSuccess={changeSession} message={message} />
  return (
    <>
      {pending && (
        <button className="secondary mx-auto" onClick={retry}>
          {t('Thử đồng bộ lại bản nháp', 'Retry draft sync')}
        </button>
      )}
      <Planner key={account.id} account={account} onLogout={() => changeSession(null)} />
    </>
  )
}
