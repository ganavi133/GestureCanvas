import { useRef, useState } from 'react'

export default function VideoCalls() {
  const [room] = useState(() => 'https://meet.jit.si/GestureCanvas-' + crypto.randomUUID())
  const [message, setMessage] = useState('')
  const invite = useRef(null)
  const email = 'mailto:?subject=' + encodeURIComponent('GestureCanvas video call') +
    '&body=' + encodeURIComponent('Join my GestureCanvas call:\n\n' + room)

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(room)
      setMessage('Invite link copied.')
    } catch {
      invite.current.focus()
      invite.current.select()
      setMessage('Invite link selected. Copy it from the field.')
    }
  }

  return (
    <details id="video-calls" className="drawing-library video-calls">
      <summary>Jitsi video calls</summary>
      <div className="library-row">
        <a className="button primary" href={room} target="_blank" rel="noopener noreferrer">Open video call setup ↗</a>
        <button type="button" className="button secondary" onClick={copyInvite}>Copy invite link</button>
        <a className="button secondary" href={email}>Email invite</a>
      </div>
      <label>Invite link
        <input ref={invite} readOnly value={room} onFocus={event => event.target.select()} />
      </label>
      <p>Jitsi opens in a new tab for the camera and microphone setup. The host signs in on Jitsi to start the call.</p>
      {message && <p role="status">{message}</p>}
    </details>
  )
}
