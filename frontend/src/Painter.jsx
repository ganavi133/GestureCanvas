import { useEffect, useRef, useState } from 'react'
import DrawingLibrary from './DrawingLibrary'
import useCamera from './useCamera'

// The bottom band of the mirrored preview is the selection palette.
const PALETTE_START = 0.76
const TOOLS = [
  { name: 'Violet', color: '#704bf2' },
  { name: 'Coral', color: '#ed715c' },
  { name: 'Teal', color: '#078b83' },
  { name: 'Ink', color: '#25203c' },
  { name: 'Eraser', color: null },
]

function drawPlant(canvas) {
  const context = canvas.getContext('2d')
  const scale = Math.min(canvas.width / 540, canvas.height / 450)
  context.save()
  context.translate(canvas.width / 2, canvas.height / 2)
  context.scale(scale, scale)
  context.strokeStyle = '#365349'
  context.lineWidth = 2.5
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.stroke(new Path2D(
    'M-3 -103 Q-11 0 0 83 Q8 111 2 166 M0 83 Q-15 113 -48 139 L-65 166 M-26 120 L-51 117 M-47 139 L-39 164 ' +
    'M3 93 Q21 119 57 136 L68 157 M25 119 L31 150 L23 175 M44 131 L66 124 M3 138 L-17 159 ' +
    'M-6 -21 Q-72 -79 -108 -49 Q-85 8 -6 -21 M-6 -21 Q-47 -37 -87 -45 ' +
    'M-5 27 Q40 -46 96 -18 Q80 44 -5 27 M-5 27 Q37 9 72 -13'
  ))
  context.translate(-3, -131)
  for (let petal = 0; petal < 6; petal++) {
    context.rotate(Math.PI / 3)
    context.stroke(new Path2D('M-10 -12 C-45 -48 45 -48 10 -12'))
  }
  context.beginPath()
  context.arc(0, 0, 14, 0, 2 * Math.PI)
  context.stroke()
  context.restore()
}

export default function Painter({ practice = false, plantLesson = false, onSubmitBoard, submissionBusy, submitted }) {
  const [{ width, height }] = useState(() => matchMedia('(max-width: 650px) and (orientation: portrait)').matches
    ? { width: 960, height: 1120 } : { width: 1280, height: 720 })
  const canvas = useRef(null)
  const video = useRef(null)
  const cursor = useRef(null)
  const previewCursor = useRef(null)
  const pointerId = useRef(null)
  const lastPointer = useRef(null)
  const lastHand = useRef(null)
  const [colorIndex, setColorIndex] = useState(0)
  const [cameraEnabled, setCameraEnabled] = useState(false)
  const [cameraAttempt, setCameraAttempt] = useState(0)
  const [mode, setMode] = useState('missing')
  const [brushSize, setBrushSize] = useState(10)
  const [brushPreview, setBrushPreview] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [handSeen, setHandSeen] = useState(false)
  const [exported, setExported] = useState(false)
  const [exportError, setExportError] = useState(false)
  const [practiceStroke, setPracticeStroke] = useState(false)
  const [practiceColor, setPracticeColor] = useState(false)
  const settings = useRef(null)
  const brushTimer = useRef(null)
  const exportTimer = useRef(null)

  useEffect(() => () => {
    clearTimeout(brushTimer.current)
    clearTimeout(exportTimer.current)
  }, [])

  useEffect(() => {
    if (plantLesson) drawPlant(canvas.current)
  }, [plantLesson])

  function changeBrush(event) {
    setBrushSize(Number(event.target.value))
    setBrushPreview(true)
    clearTimeout(brushTimer.current)
    brushTimer.current = setTimeout(() => setBrushPreview(false), 650)
  }

  function draw(point, previous) {
    const color = TOOLS[colorIndex].color
    const context = canvas.current.getContext('2d')
    context.globalCompositeOperation = color ? 'source-over' : 'destination-out'
    context.strokeStyle = color || '#000'
    context.fillStyle = context.strokeStyle
    context.lineWidth = color ? brushSize : Math.max(brushSize * 2, 20)
    context.lineCap = 'round'
    context.beginPath()
    if (previous) {
      context.moveTo(previous.x * width, previous.y * height)
      context.lineTo(point.x * width, point.y * height)
      context.stroke()
    } else {
      context.arc(point.x * width, point.y * height, context.lineWidth / 2, 0, Math.PI * 2)
      context.fill()
    }
  }

  function trackHand({ mode: gesture, point }) {
    setMode(gesture)
    if (gesture !== 'missing') setHandSeen(true)
    for (const marker of [cursor.current, previewCursor.current]) {
      if (!marker) continue
      marker.hidden = !point || (marker === cursor.current && gesture === 'select')
      if (point) {
        marker.style.left = `${point.x * 100}%`
        marker.style.top = `${point.y * 100}%`
      }
    }
    if (gesture === 'select' && point.y >= PALETTE_START && point.x >= 0 && point.x < 1) {
      const selection = Math.floor(point.x * TOOLS.length)
      setColorIndex(selection)
      if (practice && !practiceColor && TOOLS[selection].color && selection !== colorIndex) {
        setPracticeColor(true)
      }
    }
    if (gesture === 'draw' && pointerId.current === null) {
      draw(point, lastHand.current)
      if (practice && !practiceStroke && lastHand.current &&
          Math.hypot(point.x - lastHand.current.x, point.y - lastHand.current.y) > .003) {
        setPracticeStroke(true)
      }
      lastHand.current = point
    } else {
      lastHand.current = null
    }
  }

  const camera = useCamera(cameraEnabled, video, trackHand, cameraAttempt)
  const cameraLabel = {
    off: 'Turn camera on',
    starting: 'Cancel camera',
    ready: 'Turn camera off',
    error: 'Retry camera',
  }[camera.status]

  function pointerPoint(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height }
  }

  function startPointer(event) {
    if (event.button !== 0 || pointerId.current !== null) return
    pointerId.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    lastHand.current = null
    lastPointer.current = pointerPoint(event)
    draw(lastPointer.current, null)
  }

  function movePointer(event) {
    if (event.pointerId !== pointerId.current) return
    const point = pointerPoint(event)
    draw(point, lastPointer.current)
    lastPointer.current = point
  }

  function endPointer(event) {
    if (event.pointerId !== pointerId.current) return
    pointerId.current = null
    lastPointer.current = null
  }

  function clear() {
    if (!window.confirm(plantLesson ? 'Reset to the unlabeled plant?' : 'Clear this drawing?')) return
    canvas.current.getContext('2d').clearRect(0, 0, width, height)
    if (plantLesson) drawPlant(canvas.current)
    lastHand.current = null
  }

  function download() {
    setExportError(false)
    const exportCanvas = document.createElement('canvas')
    exportCanvas.width = width
    exportCanvas.height = height
    const context = exportCanvas.getContext('2d')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, width, height)
    context.drawImage(canvas.current, 0, 0)
    exportCanvas.toBlob((blob) => {
      if (!blob) {
        setExportError(true)
        return
      }
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'gesturecanvas.png'
      link.click()
      setExported(true)
      clearTimeout(exportTimer.current)
      exportTimer.current = setTimeout(() => setExported(false), 1700)
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    }, 'image/png')
  }

  const brushControl = (
    <label className="brush-size">Brush size <output>{brushSize} px</output>
      <input type="range" min="2" max="36" value={brushSize} onChange={changeBrush} />
    </label>
  )

  return (
    <section className="painter" aria-label="Drawing tools">
      <aside className="camera-panel" aria-label="Camera and gestures">
        <div className="camera-copy">
          <h2>Gesture camera</h2>
          <span role="status" className="camera-status">
            {camera.status === 'ready' ? (mode === 'missing'
              ? (handSeen ? 'Hand out of frame' : 'Show your hand')
              : <span className="hand-ready">Ready to draw</span>) :
              {off: 'Camera off', starting: 'Starting camera…', error: 'Camera unavailable'}[camera.status]}
          </span>
          {camera.status !== 'error' && (
            <p>{cameraEnabled
              ? 'One finger draws. Hold two fingers over a preview swatch to select it.'
              : 'Mouse and touch are ready. Turn on your camera to draw with your hand.'}</p>
          )}
        </div>
        {practice && (
          <div className="gesture-practice">
            <h2>Gesture practice</h2>
            <ol>
              <li>Turn on the camera. Hold up one index finger and move it to draw a line.</li>
              <li>Hold up two fingers. Move the fingertip dot onto a different color in the camera preview.</li>
            </ol>
            <p role="status">
              {practiceStroke ? '✓ Stroke detected.' : 'Waiting for a gesture stroke.'}{' '}
              {practiceColor ? '✓ Color changed.' : 'Waiting for a gesture color change.'}
            </p>
          </div>
        )}
        <div className={`camera-preview${collapsed ? ' preview-collapsed' : ''}`} id="camera-preview"
          hidden={!cameraEnabled || camera.status === 'error'}>
          <video ref={video} autoPlay muted playsInline />
          <div className="preview-colors" style={{ top: `${PALETTE_START * 100}%` }} aria-hidden="true">
            {TOOLS.map((tool, i) => <span key={tool.name} style={{background:tool.color || '#686272'}}>
              {i === colorIndex ? '✓' : tool.color ? '' : '⌫'}
            </span>)}
          </div>
          <i className="hand-cursor" ref={previewCursor} hidden aria-hidden="true" />
        </div>
        <button type="button" className="button secondary" onClick={() => {
          if (camera.status === 'error') setCameraAttempt(count => count + 1)
          else {
            setCameraEnabled(!cameraEnabled)
            if (!cameraEnabled) {
              setHandSeen(false)
              setCollapsed(false)
            }
          }
        }}>{cameraLabel}</button>
        {camera.status === 'ready' && <button className="button secondary preview-toggle" type="button"
          aria-controls="camera-preview" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? 'Show preview' : 'Collapse preview'}
        </button>}
        {camera.status === 'error' && <p className="error" role="alert">{camera.error}</p>}
      </aside>
      <div className="canvas-area">
        <div className="drawing-stage" style={{ '--page-ratio': width / height }}>
          <canvas
            ref={canvas}
            width={width}
            height={height}
            aria-label="Drawing canvas"
            onPointerDown={startPointer}
            onPointerMove={movePointer}
            onPointerUp={endPointer}
            onPointerCancel={endPointer}
            onLostPointerCapture={endPointer}
          />
          {brushPreview && <span className="brush-preview" aria-hidden="true" style={{
            width: `${(TOOLS[colorIndex].color ? brushSize : Math.max(brushSize * 2,20)) / width * 100}%`,
            borderColor: TOOLS[colorIndex].color || '#41404a',
          }} />}
          <div className="hand-cursor" ref={cursor} hidden aria-hidden="true" />
        </div>
      </div>
      <div className="toolbar">
        <div className="color-strip" role="group" aria-label="Brush colors and eraser">
          {TOOLS.map((tool, index) => (
            <button key={tool.name} className="color-button" type="button" aria-pressed={index === colorIndex}
              onClick={() => setColorIndex(index)}>
              <span className="swatch" style={{background:tool.color || '#615968'}} aria-hidden="true">
                {index === colorIndex ? '✓' : tool.color ? '' : '⌫'}
              </span>{tool.name}
            </button>
          ))}
        </div>
        <div className="brush-actions">
          <div className="desktop-brush">{brushControl}</div>
          <button type="button" className="button secondary mobile-settings"
            onClick={() => settings.current.showModal()}>Brush settings</button>
          <button type="button" className="button secondary" onClick={clear}>{plantLesson ? 'Reset plant' : 'Clear'}</button>
          {onSubmitBoard && (
            <button type="button" className="button primary" disabled={submissionBusy}
              onClick={() => onSubmitBoard(canvas.current.toDataURL('image/png').split(',')[1])}>
              {submissionBusy ? 'Submitting…' : submitted ? 'Resubmit board' : 'Submit to teacher'}
            </button>
          )}
          <button type="button" className="button primary" onClick={download}>{exported ? '✓ PNG ready' : 'Download PNG'}</button>
        </div>
        <span className="visually-hidden" role="status">{exported ? 'PNG download started' : ''}</span>
        {exportError && <p role="alert" className="error">Could not export PNG. Try again.</p>}
      </div>
      <DrawingLibrary canvas={canvas} onLoad={image => {
        const context = canvas.current.getContext('2d')
        const scale = Math.min(width / image.width, height / image.height)
        const imageWidth = image.width * scale
        const imageHeight = image.height * scale
        context.globalCompositeOperation = 'source-over'
        context.clearRect(0, 0, width, height)
        context.drawImage(image, (width - imageWidth) / 2, (height - imageHeight) / 2, imageWidth, imageHeight)
        lastHand.current = null
        lastPointer.current = null
      }} />
      <dialog className="settings-sheet" ref={settings} aria-labelledby="settings-title">
        <h2 id="settings-title">Brush settings</h2>
        {brushControl}
        <form method="dialog"><button type="submit" className="button primary">Done</button></form>
      </dialog>
    </section>
  )
}
