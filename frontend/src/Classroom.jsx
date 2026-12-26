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
  const [pageCursors, setPageCursors] = useState([0])
  const [pageLoading, setPageLoading] = useState(false)
  const [retryPage, setRetryPage] = useState(0)
  const after = pageCursors.at(-1)

  useEffect(() => {
    if (code && !/^[a-f0-9]{24}$/.test(code)) {
      setError('This classroom invite link is invalid.')
      return
    }
    const controller = new AbortController()
    let timer
    let isHost = false
    async function load() {
      try {
        const response = await fetch(code ? '/api/classroom/' + code + '?after=' + after : '/api/me', { signal: controller.signal })
        if (response.status === 401) {
          window.location.replace('/login?next=' + encodeURIComponent(code ? classroomUrl(code) : '/classroom'))
          return
        }
        if (!response.ok) throw new Error(response.status === 404 ? 'Classroom not found.' : 'Could not load the classroom.')
        if (code) {
          const data = await response.json()
          if (controller.signal.aborted) return
          isHost = data.host
          setRoom({ ...data, after })
          if (data.host) {
            setSelected(previous => previous.map(item =>
              data.submissions.find(submission => submission.id === item.id) ?? item
            ))
          }
        }
        setError('')
        setReady(true)
      } catch (error) {
        if (error.name !== 'AbortError') setError(error.message)
      } finally {
        if (!controller.signal.aborted) {
          setPageLoading(false)
          if (isHost) timer = setTimeout(load, 5000)
        }
      }
    }
    load()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [code, after, retryPage])

  function changePage(cursors) {
    setPageLoading(true)
    setPageCursors(cursors)
  }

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
  const pageReady = room?.after === after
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
            {pageLoading && <p role="status">Loading submissions…</p>}
            {pageReady && room.submissions.length > 0 && (
              <>
                <p>Choose up to two submissions to compare.</p>
                <div className="library-row">
                  {room.submissions.map(item => (
                    <button type="button" key={item.id} className="button secondary" disabled={pageLoading}
                      aria-pressed={selected.some(board => board.id === item.id)}
                      onClick={() => setSelected(previous => previous.some(board => board.id === item.id)
                        ? previous.filter(board => board.id !== item.id)
                        : [...previous.slice(-1), item])}>
                      {item.name}
                    </button>
                  ))}
                </div>
              </>
            )}
            {!pageLoading && pageReady && room.submissions.length === 0 && <p>No submissions on this page.</p>}
            {!pageLoading && !pageReady && (
              <button type="button" className="button secondary" onClick={() => {
                setPageLoading(true)
                setRetryPage(previous => previous + 1)
              }}>Retry page</button>
            )}
            {(pageCursors.length > 1 || room.next_cursor != null) && (
              <nav className="library-row" aria-label="Submission pages">
                <button type="button" className="button secondary" disabled={pageLoading || pageCursors.length === 1}
                  onClick={() => changePage(pageCursors.slice(0, -1))}>Previous</button>
                <span>Page {pageCursors.length}</span>
                <button type="button" className="button secondary" disabled={pageLoading || !pageReady || room.next_cursor == null}
                  onClick={() => changePage([...pageCursors, room.next_cursor])}>Next</button>
              </nav>
            )}
            <div className="classroom-compare">
              {selected.map(item => (
                <figure key={item.id}>
                  <img src={'/api/classroom/' + code + '/submissions/' + item.id + '?v=' + item.version} alt={'Submitted drawing by ' + item.name} />
                  <figcaption>{item.name}</figcaption>
                  <button type="button" className="button secondary" aria-label={'Remove ' + item.name + ' from comparison'}
                    onClick={() => setSelected(previous => previous.filter(board => board.id !== item.id))}>Remove</button>
                </figure>
              ))}
            </div>
          </section>
        </>
      )}
      {room && !room.host && (
        <Painter onSubmitBoard={submit} submissionBusy={busy} submitted={room.submitted} />
      )}
    </main>
  )
}
