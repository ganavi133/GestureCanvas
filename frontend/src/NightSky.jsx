import { useEffect, useRef } from 'react'

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export default function NightSky() {
  const canvasRef = useRef(null)
  useEffect(() => {
    const canvas = canvasRef.current
    const hero = canvas.closest('.hero')
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const random = seededRandom(169)
    const stars = Array.from({ length: 135 }, () => ({
      x: random(), y: random(), size: .45 + random() ** 3 * 1.4, phase: random() * 6.28,
    }))
    let w, h, frame
    let sparks = []
    let lastTrail = 0
    let visible = true
    let t = 0, last = 0
    let x = 0, y = 0, targetX = 0, targetY = 0

    function draw(now) {
      frame = undefined
      const dt = last ? Math.min((now - last) / 1000, .06) : 0
      last = now
      if (!reduced.matches) t += dt
      const ease = 1 - Math.exp(-dt * 7)
      x += (targetX - x) * ease
      y += (targetY - y) * ease
      const dx = reduced.matches ? 0 : x * 13 + Math.sin(t * .24) * 2
      const dy = reduced.matches ? 0 : y * 7
      ctx.clearRect(0, 0, w, h)
      for (const star of stars) {
        ctx.globalAlpha = .65 + .3 * Math.sin(t * .85 + star.phase)
        ctx.fillStyle = '#e9eeff'
        ctx.beginPath()
        ctx.arc(star.x * w + dx * star.size, star.y * h + dy * star.size, star.size, 0, 2 * Math.PI)
        ctx.fill()
      }
      sparks = sparks.filter(spark => now - spark.born < spark.duration)
      for (const spark of sparks) {
        const age = (now - spark.born) / spark.duration
        const travel = age * (2 - age)
        const px = spark.x + spark.dx * travel
        const py = spark.y + spark.dy * travel
        const radius = spark.radius * (1 - age * .65)
        ctx.globalAlpha = (1 - age) ** 1.2
        ctx.fillStyle = spark.color
        ctx.beginPath()
        for (let i = 0; i < 8; i++) {
          const angle = i * Math.PI / 4
          const reach = i % 2 === 0 ? radius : radius * .25
          ctx.lineTo(px + Math.cos(angle) * reach, py + Math.sin(angle) * reach)
        }
        ctx.closePath()
        ctx.fill()
      }
      ctx.globalAlpha = 1
      if (!reduced.matches && visible && !document.hidden) frame = requestAnimationFrame(draw)
    }

    function refresh() {
      cancelAnimationFrame(frame)
      last = 0
      sparks = []
      if (w && h && visible && !document.hidden) draw(performance.now())
    }
    function resize() {
      w = canvas.clientWidth
      h = canvas.clientHeight
      if (!w || !h) return
      const ratio = Math.min(devicePixelRatio || 1, 1.5)
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      refresh()
    }
    function emitStars(event, count, spread) {
      if (reduced.matches || event.target.closest('a, button')) return
      const rect = canvas.getBoundingClientRect()
      const now = performance.now()
      for (let i = 0; i < count; i++) {
        const angle = (i + Math.random()) / count * Math.PI * 2
        const distance = spread * (.35 + Math.random() * .65)
        sparks.push({
          x: event.clientX - rect.left, y: event.clientY - rect.top,
          dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance,
          born: now, duration: 620 + Math.random() * 400, radius: 3 + Math.random() * 4,
          color: i % 2 ? '#b5d9ff' : '#ffffff',
        })
      }
      if (sparks.length > 150) sparks.splice(0, sparks.length - 150)
    }
    function burst(event) {
      if (event.button === 0) emitStars(event, 18, 75)
    }
    function move(event) {
      if (reduced.matches) return
      const rect = canvas.getBoundingClientRect()
      const px = event.clientX - rect.left, py = event.clientY - rect.top
      if ((event.buttons & 1) && performance.now() - lastTrail > 35) {
        emitStars(event, 2, 16)
        lastTrail = performance.now()
      }
      targetX = Math.max(-1, Math.min(1, px / w * 2 - 1))
      targetY = Math.max(-1, Math.min(1, py / h * 2 - 1))
    }
    function reset() { targetX = 0; targetY = 0 }
    const size = new ResizeObserver(resize)
    const view = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh() })
    size.observe(canvas)
    view.observe(canvas)
    hero.addEventListener('pointermove', move)
    hero.addEventListener('pointerdown', burst)
    hero.addEventListener('pointerleave', reset)
    reduced.addEventListener('change', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      cancelAnimationFrame(frame)
      size.disconnect()
      view.disconnect()
      hero.removeEventListener('pointermove', move)
      hero.removeEventListener('pointerdown', burst)
      hero.removeEventListener('pointerleave', reset)
      reduced.removeEventListener('change', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return <canvas className="night-sky" ref={canvasRef} aria-hidden="true" />
}
