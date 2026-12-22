import { useEffect, useRef, useState } from 'react'
import { StrokeDemo, StrokeGallery } from './StudioSamples'

function Film({ name, label, hero = false }) {
  const video = useRef(null)
  const [still, setStill] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [playing, setPlaying] = useState(false)
  const poster = `/images/${name}-film.jpg`

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    function update() { setStill(preference.matches) }
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (hero || still) return
    const clip = video.current
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      clip.play().catch(() => {})
      observer.disconnect()
    }, { threshold: .5 })
    observer.observe(clip)
    return () => observer.disconnect()
  }, [hero, still])

  return (
    <div className="film">
      {still ? <img src={poster} alt={label} fetchPriority={hero ? 'high' : 'auto'} /> : (
        <>
          <video ref={video} poster={poster} src={`/images/${name}-film.webm`} autoPlay={hero}
            muted playsInline loop preload={hero ? 'none' : 'metadata'} aria-label={label}
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
          <div className="film-buttons">
            <button type="button" className="button secondary" onClick={() => {
              if (video.current.paused) video.current.play().catch(() => {})
              else video.current.pause()
            }}>{playing ? 'Pause' : 'Play'}</button>
            {!hero && <button type="button" className="button secondary" onClick={() => {
              video.current.currentTime = 0
              video.current.play().catch(() => {})
            }}>Replay clip</button>}
          </div>
        </>
      )}
    </div>
  )
}

export default function Home() {
  return (
    <main className="home">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Gesture Canvas</p>
          <h1>Paint with <em>your hands.</em></h1>
          <p className="hero-description">Draw in the air with your webcam, or make your mark with a mouse or touch.</p>
          <div className="hero-actions">
            <a className="button primary" href="/canvas">Open painter <span aria-hidden="true">↗</span></a>
            <a className="button secondary" href="#try-a-stroke">Try a stroke</a>
          </div>
        </div>
        <Film name="hero" label="An illustrated hand paints a violet stroke, then switches to coral" hero />
      </section>
      <StrokeDemo />
      <section className="gesture-guide home-section" id="studio-tools">
        <h2>Inside the studio</h2>
        <p>Log in or create an account to use the painter, save drawings, join Jitsi calls, and generate lesson quizzes.</p>
        <div className="guide-grid">
          <article>
            <div>
              <h3>Start drawing</h3>
              <p>Open the painter and draw with your mouse or touch. For hands-free drawing, select “Turn camera on.”</p>
            </div>
          </article>
          <article>
            <div>
              <h3>Draw with gestures</h3>
              <p>Hold up your index finger and move it to paint. Raise two fingers over a color swatch to switch colors.</p>
            </div>
          </article>
          <article>
            <div>
              <h3>Adjust and save</h3>
              <p>Adjust the brush size or erase a mark. Save a drawing to your account to reopen later, or download it as a PNG.</p>
            </div>
          </article>
          <article>
            <div>
              <h3>Teach over a video call</h3>
              <p>Open “Jitsi video calls” in the painter and select “Open video call setup.” The call opens in a separate tab, and you can copy or email the invite link to students.</p>
            </div>
          </article>
          <article>
            <div>
              <h3>Take a lesson quiz</h3>
              <p>Open Lesson Quizzes and upload a PDF or Word lesson. Answer the generated questions, then submit to reveal your score, explanations, and source excerpts.</p>
            </div>
          </article>
        </div>
        <div className="guide-grid motion-guide">
          <figure><Film name="draw" label="One raised finger paints a violet curve" /><figcaption>Raise one finger and trace a curve to draw.</figcaption></figure>
          <figure><Film name="select" label="Two raised fingers select the coral swatch" /><figcaption>Hold two fingers over a preview swatch to select it.</figcaption></figure>
        </div>
      </section>
      <section className="home-section" aria-labelledby="teaching-heading">
        <h2 id="teaching-heading">Teach with GestureCanvas</h2>
        <div className="guide-grid">
          <article>
            <div>
              <h3>Draw and label a plant</h3>
              <p>Sketch a plant live, ask students what its parts do, and download the finished diagram.</p>
              <a className="button secondary teaching-link" href="/canvas?lesson=plant">Open plant activity</a>
            </div>
          </article>
          <article>
            <div>
              <h3>Practice the gestures</h3>
              <p>Get live feedback when you draw with one finger and switch colors with two.</p>
              <a className="button secondary teaching-link" href="/canvas?practice=gestures">Start gesture practice</a>
            </div>
          </article>
        </div>
      </section>
      <StrokeGallery />
    </main>
  )
}
