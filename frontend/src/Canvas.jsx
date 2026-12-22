import { useEffect, useState } from 'react'
import Painter from './Painter'
import VideoCalls from './VideoCalls'

export default function Canvas() {
  const activity = new URLSearchParams(window.location.search)
  const [user, setUser] = useState(null)
  const [error, setError] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    async function loadUser() {
      try {
        const response = await fetch('/api/me', { signal: controller.signal })
        if (response.status === 401) {
          const next = encodeURIComponent('/canvas' + window.location.search)
          window.location.replace('/login?next=' + next)
          return
        }
        if (!response.ok) throw new Error('Unable to load session')
        setUser(await response.json())
      } catch (error) {
        if (error.name !== 'AbortError') setError('Couldn’t load your session. Reload to try again.')
      }
    }

    loadUser()
    return () => controller.abort()
  }, [])

  async function logout() {
    setError('')
    setLoggingOut(true)
    try {
      const response = await fetch('/auth/logout', { method: 'POST' })
      if (!response.ok) throw new Error('Unable to log out')
      window.location.replace('/login')
    } catch {
      setError('Couldn’t log out. Please try again.')
      setLoggingOut(false)
    }
  }

  return (
    <main className="studio">
      <div className="studio-heading">
        <div>
          <h1>Painter</h1>
          {user && <p>{user.name || user.email}</p>}
        </div>
        {user ? (
          <button className="button button-outline button-small" type="button" disabled={loggingOut} onClick={logout}>
            {loggingOut ? 'Logging out…' : 'Log out'}
          </button>
        ) : <a className="button button-outline button-small" href="/login">Log in</a>}
      </div>
      {user && <nav className="painter-links" aria-label="Painter shortcuts">
        <a href="/quizzes">Lesson Quizzes</a>
        <a href="#video-calls" onClick={() => { document.getElementById('video-calls').open = true }}>Jitsi video calls</a>
      </nav>}
      {user && <VideoCalls />}
      {error && <p className="error" role="alert">{error}</p>}
      {!user && !error && <p role="status">Checking your session…</p>}
      {user && activity.get('lesson') === 'plant' && (
        <details className="lesson-prompt" open>
          <summary>Classroom activity · Parts of a plant</summary>
          <ol>
            <li>Look at the plant outline. Find its four main parts before writing any labels.</li>
            <li>Ask students to name each part. Write their answers beside the plant and draw arrows to the matching parts.</li>
            <li>Ask which part takes in water and how water reaches the leaves. Trace the route in a second color, then select <strong>Download PNG</strong> to share the diagram.</li>
          </ol>
        </details>
      )}
      {user && <Painter plantLesson={activity.get('lesson') === 'plant'} practice={activity.get('practice') === 'gestures'} />}
    </main>
  )
}
