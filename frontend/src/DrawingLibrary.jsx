import { useEffect, useState } from 'react'

export default function DrawingLibrary({ canvas, onLoad }) {
  const [drawings, setDrawings] = useState([])
  const [title, setTitle] = useState('')
  const [selected, setSelected] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/drawings', { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error()
      return response.json()
    }).then(setDrawings).catch(error => {
      if (error.name !== 'AbortError') setMessage('Could not load your saved drawings.')
    })
    return () => controller.abort()
  }, [])

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/drawings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, png: canvas.current.toDataURL('image/png').split(',')[1] }),
      })
      if (!response.ok) throw new Error()
      const drawing = await response.json()
      setDrawings(previous => [drawing, ...previous])
      setSelected(String(drawing.id))
      setTitle('')
      setMessage('Drawing saved to your account.')
    } catch {
      setMessage('Could not save the drawing.')
    } finally {
      setBusy(false)
    }
  }

  async function open() {
    if (!window.confirm('Replace this canvas with the saved drawing?')) return
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/drawings/' + selected)
      if (!response.ok) throw new Error()
      const image = await createImageBitmap(await response.blob())
      try {
        onLoad(image)
      } finally {
        image.close()
      }
      setMessage('Saved drawing opened.')
    } catch {
      setMessage('Could not open the drawing.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <details id="drawing-library" className="drawing-library">
      <summary>Saved drawings</summary>
      <form onSubmit={save}>
        <label>Drawing title <input required maxLength={100} value={title} onChange={event => setTitle(event.target.value)} /></label>
        <button className="button secondary" disabled={busy}>Save drawing</button>
      </form>
      <div className="library-row">
        <label>My drawings <select value={selected} onChange={event => setSelected(event.target.value)}>
          <option value="">Choose a drawing</option>
          {drawings.map(drawing => <option key={drawing.id} value={drawing.id}>{drawing.title}</option>)}
        </select></label>
        <button type="button" className="button secondary" disabled={busy || !selected} onClick={open}>Open drawing</button>
      </div>
      {message && <p role="status">{message}</p>}
    </details>
  )
}
