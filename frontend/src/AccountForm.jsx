import { useEffect, useState } from 'react'

const googleErrors = {
  unconfigured: 'Google sign-in still needs to be configured.',
  unavailable: 'Google sign-in is temporarily unavailable.',
  signin: 'Google sign-in didn’t finish. Please try again.',
}

export default function AccountForm({ mode }) {
  const signup = mode === 'signup'
  const requestedPage = new URLSearchParams(window.location.search).get('next')
  const classroomInvite = /^\/classroom\?room=[a-f0-9]{24}$/.test(requestedPage)
  const next = classroomInvite || ['/classroom', '/canvas', '/quizzes', '/#try-a-stroke', '/canvas?lesson=plant', '/canvas?practice=gestures'].includes(requestedPage)
    ? requestedPage : '/'
  const [googleAvailable, setGoogleAvailable] = useState(false)
  const [error, setError] = useState(() => {
    const code = new URLSearchParams(window.location.search).get('error')
    return Object.hasOwn(googleErrors, code) ? googleErrors[code] : ''
  })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/auth/options', { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((options) => {
        if (options?.google) setGoogleAvailable(true)
      })
      .catch(() => {
        // The local account form can still be used if this request fails.
      })
    return () => controller.abort()
  }, [])

  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const credentials = { email: form.get('email'), password: form.get('password') }
    if (signup) credentials.name = form.get('name')
    setError('')
    setBusy(true)
    try {
      const response = await fetch(signup ? '/auth/signup' : '/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      })
      if (!response.ok) {
        const body = await response.json()
        setError(typeof body.detail === 'string' ? body.detail : 'Check your details and try again.')
        setBusy(false)
        return
      }
      window.location.assign(next)
    } catch {
      setError('Couldn’t reach GestureCanvas. Please try again.')
      setBusy(false)
    }
  }

  return (
    <main className="account-layout">
      <section className="account-card">
        <h1>{signup ? 'Create your account' : 'Log in'}</h1>
        <form onSubmit={submit}>
          {signup && (
            <label>
              Name
              <input name="name" autoComplete="name" maxLength={100} required />
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" autoComplete="username" maxLength={320} required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete={signup ? 'new-password' : 'current-password'}
              minLength={signup ? 15 : undefined}
              maxLength={128}
              aria-describedby={signup ? 'password-length' : undefined}
              required
            />
            {signup && <span className="field-hint" id="password-length">Use at least 15 characters.</span>}
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="button full-width" disabled={busy}>
            {busy ? 'Please wait…' : signup ? 'Sign up' : 'Log in'}
          </button>
        </form>
        {googleAvailable && <a className="button button-outline full-width" href={next === '/' ? '/auth/google' : '/auth/google?next=' + encodeURIComponent(next)}>Continue with Google</a>}
        <p className="account-switch">
          {signup ? 'Already have an account?' : 'New to GestureCanvas?'}{' '}
          <a href={(signup ? '/login' : '/signup') + (next === '/' ? '' : '?next=' + encodeURIComponent(next))}>
            {signup ? 'Log in' : 'Sign up'}
          </a>
        </p>
      </section>
    </main>
  )
}
