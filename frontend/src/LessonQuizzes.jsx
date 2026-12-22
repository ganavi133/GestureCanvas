import { useEffect, useRef, useState } from 'react'

const providers = { groq: 'Groq', gemini: 'Gemini', ollama: 'Ollama', openai: 'OpenAI' }

export default function LessonQuizzes() {
  const [signedIn, setSignedIn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [quiz, setQuiz] = useState(null)
  const [answers, setAnswers] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [progress, setProgress] = useState(null)
  const activeRequest = useRef(null)

  useEffect(() => () => activeRequest.current?.abort(), [])

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/me', { signal: controller.signal }).then(response => {
      if (response.status === 401) window.location.replace('/login?next=%2Fquizzes')
      else if (response.ok) setSignedIn(true)
      else setError('Could not check your sign-in. Reload to try again.')
    }).catch(error => {
      if (error.name !== 'AbortError') setError('Could not check your sign-in. Reload to try again.')
    })
    return () => controller.abort()
  }, [])

  async function generate(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const file = form.get('lesson')
    const format = file.name.split('.').pop().toLowerCase()
    if (!['pdf', 'docx'].includes(format) || file.size > 25 * 1024 * 1024) {
      setError('Choose a PDF or Word (.docx) file of 25 MB or less.')
      return
    }
    const controller = new AbortController()
    activeRequest.current = controller
    setBusy(true)
    setError('')
    setQuiz(null)
    setProgress(null)
    setSubmitted(false)
    setAnswers({})
    try {
      const params = new URLSearchParams({
        format, difficulty: form.get('difficulty'), topic: form.get('topic').trim(), stream: 'true', count: '10',
      })
      const response = await fetch('/api/quizzes/generate?' + params, {
        method: 'POST', body: file, signal: controller.signal,
      })
      if (response.status === 401) {
        window.location.assign('/login?next=%2Fquizzes')
        return
      }
      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.detail || 'Could not generate the quiz.')
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffered = ''
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          const lines = (buffered + value).split('\n')
          buffered = lines.pop()
          for (const line of lines.filter(Boolean)) {
            const update = JSON.parse(line)
            if (update.phase === 'error') throw new Error(update.detail)
            if (update.phase === 'checking') setProgress(update)
            if (update.phase === 'partial') {
              setProgress({ verified: update.questions.length, requested: update.questions.length + update.omitted, provider: update.provider })
            }
            if (update.phase === 'complete') setQuiz(update)
          }
        }
      } finally {
        reader.releaseLock()
      }
    } catch (error) {
      if (error.name !== 'AbortError') setError(error.message)
    } finally {
      activeRequest.current = null
      setBusy(false)
    }
  }

  const score = quiz?.questions.filter((item, index) => answers[index] === item.correct_index).length

  return (
    <main className="quiz-page">
      <h1>Lesson Quizzes</h1>
      {error && <p role="alert" className="error">{error}</p>}
      {!signedIn && !error && <p role="status">Checking your session…</p>}
      {signedIn && (
        <form className="quiz-upload" onSubmit={generate}>
          <label>Lesson file <input name="lesson" type="file" accept=".pdf,.docx" required /></label>
          <label>Topic (optional) <input name="topic" maxLength={100} placeholder="e.g. scientific evidence" /></label>
          <label>Difficulty <select name="difficulty">
            <option value="introductory">Introductory</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select></label>
          <button className="button primary" disabled={busy}>{busy ? 'Generating and checking questions…' : 'Generate quiz'}</button>
          <p>PDF or Word (.docx), up to 25 MB. Leave Topic blank to sample across the lesson.</p>
        </form>
      )}
      {busy && (
        <section aria-label="Quiz progress">
          <p role="status">{progress
            ? progress.verified + ' of ' + progress.requested + ' verified. Checking questions with ' + (providers[progress.provider] || 'the quiz model') + '…'
            : 'Reading the lesson…'}</p>
          <button type="button" className="button secondary" onClick={() => activeRequest.current?.abort()}>
            Cancel generation
          </button>
        </section>
      )}
      {quiz && !busy && (
        <section className="quiz-review">
          <h2>Take the quiz</h2>
          {quiz.omitted > 0 && (
            <p>{quiz.questions.length} of {quiz.questions.length + quiz.omitted} questions passed the answer check.</p>
          )}
          {quiz.warning && <p role="status">{quiz.warning}</p>}
          {quiz.questions.map((item, index) => (
            <fieldset key={index} className="quiz-question">
              <legend>{index + 1}. {item.question}</legend>
              {item.choices.map((choice, position) => (
                <label className="quiz-choice" key={position}>
                  <input type="radio" name={'answer-' + index}
                    checked={answers[index] === position}
                    disabled={submitted}
                    onChange={() => setAnswers(previous => ({ ...previous, [index]: position }))} />
                  {choice}
                </label>
              ))}
              {submitted && (
                <div>
                  <p><strong>{answers[index] === item.correct_index ? 'Correct.' : 'Correct answer: ' + item.choices[item.correct_index] + '.'}</strong> {item.explanation}</p>
                  <p>{quiz.source_label} {item.source} · “{item.quote}”</p>
                </div>
              )}
            </fieldset>
          ))}
          {!submitted && <button className="button primary" type="button"
            disabled={Object.keys(answers).length !== quiz.questions.length} onClick={() => setSubmitted(true)}>Submit answers</button>}
          {submitted && <p role="status">Score: {score} of {quiz.questions.length}</p>}
        </section>
      )}
    </main>
  )
}
