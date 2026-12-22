import { useEffect, useState } from 'react'
import AccountForm from './AccountForm'
import Canvas from './Canvas'
import Classroom from './Classroom'
import Home from './Home'
import LogoutButton from './LogoutButton'
import LessonQuizzes from './LessonQuizzes'

export default function App() {
  const path = window.location.pathname.replace(/\/$/, '') || '/'
  const studio = path === '/canvas'
  const [account, setAccount] = useState(null)

  useEffect(() => {
    if (path !== '/') return
    const controller = new AbortController()
    fetch('/api/me', { signal: controller.signal })
      .then(response => response.ok ? response.json() : false)
      .then(user => setAccount(user))
      .catch(error => {
        if (error.name !== 'AbortError') setAccount(false)
      })
    return () => controller.abort()
  }, [path])

  const accountName = account ? account.name?.trim() || account.email : ''
  const initials = accountName.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()

  return (
    <div className={studio ? 'site studio-site' : 'site'}>
      <header className="site-header">
        <a className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">✧</span>
          GestureCanvas
        </a>
        {!studio && (
          <nav aria-label="Main navigation">
            <a className="nav-tools" href="/#studio-tools">Gesture guide</a>
            <a href="/quizzes">Lesson Quizzes</a>
            <a href="/classroom">Classroom</a>
            {path === '/' && account ? (
              <>
                <a className="button button-small" href="/canvas">Open painter</a>
                <div className="account-badge" title={accountName}>
                  <span className="account-avatar" aria-hidden="true">{initials}</span>
                  <span className="account-identity">
                    <small>Signed in</small>
                    <strong>{accountName}</strong>
                  </span>
                </div>
                <LogoutButton redirectTo="/" />
              </>
            ) : (path !== '/' || account === false) && (
              <>
                <a className="nav-login" href="/login">Log in</a>
                <a className="button button-small" href="/signup">Sign up</a>
              </>
            )}
          </nav>
        )}
      </header>
      {path === '/signup' && <AccountForm mode="signup" />}
      {path === '/login' && <AccountForm mode="login" />}
      {studio && <Canvas />}
      {path === '/classroom' && <Classroom />}
      {path === '/quizzes' && <LessonQuizzes />}
      {path === '/' && <Home />}
      {!['/', '/signup', '/login', '/canvas', '/quizzes', '/classroom'].includes(path) && (
        <main className="account-layout">
          <section className="account-card">
            <h1>Page not found</h1>
            <a className="button" href="/">Go home</a>
          </section>
        </main>
      )}
    </div>
  )
}
