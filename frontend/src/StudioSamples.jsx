import { useEffect, useRef, useState } from 'react'

const brushes = [['Violet','#9873ff'],['Coral','#ff827a'],['Teal','#249e92']]

export function StrokeDemo() {
  const canvas = useRef(null)
  const pointer = useRef(null)
  const [color, setColor] = useState(0)
  const [size, setSize] = useState(12)
  const [used, setUsed] = useState(false)
  const [session, setSession] = useState('checking')

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/me', { signal: controller.signal })
      .then(response => setSession(response.ok ? 'signed-in' : 'signed-out'))
      .catch(error => {
        if (error.name !== 'AbortError') setSession('signed-out')
      })
    return () => controller.abort()
  }, [])
  function mark(event, previous) {
    const node = canvas.current
    const rect = node.getBoundingClientRect()
    const point = [(event.clientX-rect.left)*node.width/rect.width,(event.clientY-rect.top)*node.height/rect.height]
    const ctx = node.getContext('2d')
    ctx.fillStyle = ctx.strokeStyle = brushes[color][1]
    ctx.lineWidth = size
    ctx.lineCap = 'round'
    ctx.beginPath()
    if (previous) {
      ctx.moveTo(...previous)
      ctx.lineTo(...point)
      ctx.stroke()
    } else {
      ctx.arc(...point, size/2, 0, Math.PI*2)
      ctx.fill()
      setUsed(true)
    }
    pointer.current = { id: event.pointerId, point }
  }
  function stop(event) {
    if (pointer.current?.id === event.pointerId) pointer.current = null
  }
  return (
    <section className="home-section demo" id="try-a-stroke">
      <div className="section-heading">
        <h2>Try a stroke</h2>
        {used && <a href="/canvas">Open full painter ↗</a>}
      </div>
      {session === 'checking' && <p role="status">Checking your session…</p>}
      {session === 'signed-out' && (
        <a className="button secondary" href="/login?next=%2F%23try-a-stroke">Log in to try a stroke</a>
      )}
      {session === 'signed-in' && <><canvas width="900" height="325" ref={canvas} aria-label="Drawing demo"
        onPointerDown={event => {
          if (event.button !== 0 || pointer.current) return
          event.currentTarget.setPointerCapture(event.pointerId)
          mark(event)
        }}
        onPointerMove={event => {
          if (pointer.current?.id === event.pointerId) mark(event, pointer.current.point)
        }}
        onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} />
      <div className="demo-tools">
        <div className="color-strip" role="group" aria-label="Demo colors">
          {brushes.map(([name, value], index) => <button key={name} type="button" className="color-button"
            aria-pressed={color === index} onClick={() => setColor(index)}>
            <span className="swatch" style={{background:value}} aria-hidden="true">{color === index ? '✓' : ''}</span>{name}
          </button>)}
        </div>
        <label className="brush-size">Brush size <output>{size} px</output>
          <input type="range" min="2" max="36" value={size} onChange={event => setSize(Number(event.target.value))} />
        </label>
        <button type="button" className="button secondary" onClick={() => {
          canvas.current.getContext('2d').clearRect(0,0,900,325)
        }}>Reset</button>
      </div></>}
    </section>
  )
}

const artwork = [
  { title:'Loose portrait', paper:'#f4ded0', strokes:[
    ['#d5868f',36,420,'M126 183 Q74 104 128 64 Q175 20 232 83 Q274 112 237 178'],
    ['#432b52',6,540,'M98 207 C143 178 104 126 127 80 C142 47 211 49 232 85 Q245 119 216 175 Q196 194 168 168 L159 232 M212 177 L229 227'],
    ['#432b52',5,220,'M141 118 Q153 104 171 117 M187 114 Q202 106 215 115 M184 119 L175 149 L189 150 M166 159 Q180 168 196 158'],
    ['#9a54bd',11,265,'M75 235 Q115 222 158 218 M224 216 Q267 220 288 239'],
    ['#ed876b',10,70,'M133 142 l18 5 M199 139 l17 -5'],
  ]},
  { title:'Neon abstract', paper:'#171328', strokes:[
    ['#6845ef',32,760,'M-5 224 C73 280 94 27 179 51 C275 77 93 217 216 198 C276 189 287 52 368 57'],
    ['#ff77aa',13,600,'M-8 166 C90 167 86 74 152 80 C203 87 116 160 157 183 C233 225 217 58 370 100'],
    ['#57dbcb',8,490,'M-4 113 C101 53 86 205 193 164 C247 144 275 93 365 160'],
    ['#fdf3ff',4,105,'M61 55 l7 11 M243 215 l12 -8 M308 41 l-3 12 M119 212 l-5 14'],
  ]},
  { title:'Quiet horizon', paper:'#f1d9a7', strokes:[
    ['#e78d70',31,95,'M179 94 a 18 18 0 1 0 1 0'],
    ['#987fb2',15,445,'M-5 181 L81 87 L121 139 L165 101 L221 158 L277 85 L365 173'],
    ['#4d8690',23,455,'M-5 199 Q84 121 146 193 Q188 223 246 174 T365 196'],
    ['#316b76',27,400,'M-5 225 Q86 201 154 225 T365 230'],
    ['#eba287',5,180,'M141 206 h78 M156 218 h38 M160 235 h48'],
  ]},
]

function ArtCard({ art }) {
  const canvas = useRef(null)
  const frame = useRef(null)
  function paint(progress) {
    const ctx = canvas.current.getContext('2d')
    ctx.fillStyle = art.paper
    ctx.fillRect(0,0,360,248)
    ctx.lineCap = ctx.lineJoin = 'round'
    art.strokes.forEach(([color,width,length,path], index) => {
      const amount = Math.min(1, progress * art.strokes.length - index)
      if (amount <= 0) return
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.setLineDash(amount === 1 ? [] : [amount * length, 10000])
      ctx.stroke(new Path2D(path))
    })
  }
  useEffect(() => {
    paint(1)
    return () => cancelAnimationFrame(frame.current)
  }, [art])
  function replay() {
    cancelAnimationFrame(frame.current)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      paint(1)
      return
    }
    const start = performance.now()
    paint(0)
    function tick(now) {
      const progress = Math.min(1,(now-start)/2500)
      paint(progress)
      if (progress < 1) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }
  return <article className="art-card">
    <canvas ref={canvas} width="360" height="248" aria-label={art.title} />
    <div><h3>{art.title}</h3><button type="button" className="button secondary" onClick={replay}>Replay strokes</button></div>
  </article>
}

export function StrokeGallery() {
  return <section className="home-section gallery" aria-labelledby="gallery-heading">
    <h2 id="gallery-heading">Made with strokes</h2>
    <div className="gallery-grid">{artwork.map(art => <ArtCard key={art.title} art={art} />)}</div>
  </section>
}
