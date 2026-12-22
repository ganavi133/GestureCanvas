import { useEffect, useState } from 'react'
import Painter from './Painter'
import VideoCalls from './VideoCalls'

function classroomUrl(code) {
  return '/classroom?room=' + code
}

export default function Classroom() {
  const code = new URLSearchParams(window.location.search).get('room')
  const [room, setRoom] = useState(null)
  const [ready, setReady] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selected, setSelected] = useState([])

  useEffect(() => {
    if (code && !/^[a-f0-9]{24}$/.test(code)) {
      setError('This classroom invite link is invalid.')
      return
    }
    const controller = new AbortController()
    let timer
    async function load() {
      try {
        const response = await fetch(code ? '/api/classroom/' + code : '/api/me', { signal: controller.signal })
        if (response.status === 401) {
          window.location.replace('/login?next=' + encodeURIComponent(code ? classroomUrl(code) : '/classroom'))
          return
        }
        if (!response.ok) throw new Error(response.status === 404 ? 'Classroom not found.' : 'Could not load the classroom.')
        if (code) {
          const data = await response.json()
          setRoom(data)
          if (data.host) timer = setTimeout(load, 5000)
        }
        setError('')
        setReady(true)
      } catch (error) {
        if (error.name !== 'AbortError') setError(error.message)
      }
    }
    load()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [code])

  async function create(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const response = await fetch('/api/classroom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      })
      if (!response.ok) throw new Error('Could not create the classroom.')
      const created = await response.json()
      window.location.assign(classroomUrl(created.code))
    } catch (error) {
      setError(error.message)
      setBusy(false)
    }
  }

  async function submit(png) {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const response = await fetch('/api/classroom/' + code + '/submission', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ png }),
      })
      if (!response.ok) throw new Error('Could not submit your board. Your drawing is still on the canvas.')
      setRoom(previous => ({ ...previous, submitted: true }))
      setNotice('Board submitted to your teacher.')
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  const invite = code ? new URL(classroomUrl(code), window.location.origin).href : ''
  const boards = room?.host ? room.submissions.filter(item => selected.includes(item.id)) : []

  return (
    <main className="studio classroom">
      <h1>Classroom boards</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!ready && !error && <p role="status">Opening classroom…</p>}
      {ready && !code && (
        <form className="quiz-upload" onSubmit={create}>
          <label>What should students draw?
            <input required maxLength={300} value={prompt} onChange={event => setPrompt(event.target.value)} />
          </label>
          <button className="button primary" disabled={busy}>Create classroom</button>
        </form>
      )}
      {room && <p className="classroom-prompt">{room.prompt}</p>}
      {room?.host && (
        <>
          <section className="drawing-library">
            <h2>Invite students</h2>
            <div className="library-row">
              <label>Classroom invite link <input readOnly value={invite} onFocus={event => event.target.select()} /></label>
              <button type="button" className="button secondary" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(invite)
                  setNotice('Classroom invite copied.')
                } catch {
                  setNotice('Select and copy the classroom invite link.')
                }
              }}>Copy classroom invite</button>
            </div>
            <p>Students sign in to open their own boards. You’ll see their submissions here.</p>
          </section>
          <VideoCalls />
          <section>
            <h2>Submitted boards</h2>
            {room.submissions.length ? (
              <>
                <p>Choose up to two submissions to compare.</p>
                <div className="library-row">
                  {room.submissions.map(item => (
                    <button type="button" key={item.id} className="button secondary" aria-pressed={selected.includes(item.id)}
                      onClick={() => setSelected(previous => previous.includes(item.id) ? previous.filter(id => id !== item.id) : [...previous.slice(-1), item.id])}>
                      {item.name}
                    </button>
                  ))}
                </div>
                <div className="classroom-compare">
                  {boards.map(item => (
                    <figure key={item.id}>
                      <img src={'/api/classroom/' + code + '/submissions/' + item.id + '?v=' + (item.version || 0)} alt={'Submitted drawing by ' + item.name} />
                      <figcaption>{item.name}</figcaption>
                    </figure>
                  ))}
                </div>
              </>
            ) : <p>No submissions yet.</p>}
          </section>
        </>
      )}
      {room && !room.host && (
        <Painter onSubmitBoard={submit} submissionBusy={busy} submitted={room.submitted} />
      )}
    </main>
  )
}
