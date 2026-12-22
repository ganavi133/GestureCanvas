import { useState } from 'react'

export default function LogoutButton({ redirectTo = '/login' }) {
  const [loggingOut, setLoggingOut] = useState(false)
  const [error, setError] = useState('')

  async function logout() {
    setError('')
    setLoggingOut(true)
    try {
      const response = await fetch('/auth/logout', { method: 'POST' })
      if (!response.ok) throw new Error('Unable to log out')
      window.location.replace(redirectTo)
    } catch {
      setError('Couldn’t log out. Please try again.')
      setLoggingOut(false)
    }
  }

  return (
    <>
      <button className="button button-outline button-small" type="button" disabled={loggingOut} onClick={logout}>
        {loggingOut ? 'Logging out…' : 'Log out'}
      </button>
      {error && <span role="alert" className="error">{error}</span>}
    </>
  )
}
