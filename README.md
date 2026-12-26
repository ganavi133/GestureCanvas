# ✧ GestureCanvas

Paint in the air with your webcam, sketch with a mouse or touch, and teach with individual classroom boards.

**[Open GestureCanvas](https://gesturecanvas.onrender.com/)** · [Painter](https://gesturecanvas.onrender.com/canvas) · [Classroom](https://gesturecanvas.onrender.com/classroom) · [Lesson quizzes](https://gesturecanvas.onrender.com/quizzes)

[![GestureCanvas homepage showing the webcam painting demo](docs/homepage.png)](https://gesturecanvas.onrender.com/)

## Try your first drawing

1. Sign in with Google or create an account with your email. Choose **Open painter**.
2. Draw with your mouse or finger. For hand tracking, choose **Turn camera on**. MediaPipe processes the camera feed in your browser.
3. Adjust the brush size or use the eraser. Open **Saved drawings** to name and save your work, or choose **Download PNG** for a local copy.

| One finger draws | Two fingers select a tool |
| :---: | :---: |
| ![Index finger tracing a violet curve](frontend/public/images/draw-film.jpg) | ![Two fingers selecting the coral swatch](frontend/public/images/select-film.jpg) |
| Move your raised index finger to paint. | Hover over a swatch in the camera preview. |

## Teach a lesson

Try the [plant activity](https://gesturecanvas.onrender.com/canvas?lesson=plant). Ask students to name the roots, stem, leaves and flower as you mark the diagram.

[![Plant activity in the GestureCanvas painter](docs/plant-preview.png)](https://gesturecanvas.onrender.com/canvas?lesson=plant)

- **Classroom** — Create a prompt such as “Draw a leaf and label its veins.” Share the invite and bookmark it to revisit the room. Each student signs in and submits a separate board. Browse 20 submissions at a time with **Previous** and **Next**. You can compare two submissions side by side even if they appear on different pages.
- **Video calls** — Open **Jitsi video calls** in the painter. Start a meeting in another tab and share its invite separately.
- **Lesson quizzes** — Upload a text-based PDF or DOCX. Choose a topic and difficulty, then submit your answers to see a score, explanations and quotes from the lesson. Hosted AI providers may receive selected excerpts.

## How it works

```mermaid
flowchart LR
    B["Browser<br/>React + Canvas"] <-->|"Hand landmarks"| M["MediaPipe<br/>in the browser"]
    B <-->|"HTTPS"| A["FastAPI<br/>on Render"]
    A <-->|"Accounts and drawings"| D[("PostgreSQL<br/>on Neon")]
    A <-->|"Lesson excerpts and questions"| Q["Quiz providers"]
```

FastAPI serves the built React site and checks the signed-in account before reading or saving work. In a classroom, the room creator sees the teacher dashboard. Students submit PNG snapshots. The dashboard checks the current page for updates every five seconds, and a resubmission replaces that student's earlier drawing.

For the room owner, `GET /api/classroom/{code}` returns up to 20 submissions by default, ordered by student ID. If another page exists, the response includes a `next_cursor`. Pass that value as the `after` query parameter to continue. A `null` cursor marks the last page. Student responses contain their own submission status.

[Classroom API](backend/app/classroom.py) · [Database models](backend/app/models.py) · [Quiz generation](backend/app/quizzes.py) · [Original Python painter](VirtualPainter.py)

## Run locally

Use Python 3.11 or newer, Node.js 22.12 or newer, and a running PostgreSQL server. Create a local database with `createdb gesturecanvas`. The example connection URL uses your local OS username.

From the repository root, set up and start FastAPI:

```sh
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp -n .env.example .env
python -c 'import secrets; print(secrets.token_urlsafe(48))'
```

Paste the generated value into `OAUTH_STATE_SECRET` in `backend/.env`. Adjust `DATABASE_URL` if your PostgreSQL setup uses a different user, password, or port.

```sh
alembic upgrade head
uvicorn app.main:create_app --factory --reload --no-access-log
```

From the repository root in a second terminal, start React:

```sh
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`, choose **Sign up**, and open the painter. The camera is optional. Use **Turn camera on** to test the hand gestures, or draw with your mouse or touch. The app serves the MediaPipe hand model and processes video in the browser. **Download PNG** exports the current drawing. Download it before leaving the painter if you want to keep it.

## Follow sign-up and login

1. [AccountForm.jsx](frontend/src/AccountForm.jsx) sends name, email, and password to `POST /auth/signup`. In DevTools → Network, use a disposable password for practice because the submitted form body is visible there.
2. [credentials.py](backend/app/credentials.py) hashes the password with Argon2id before saving the account in PostgreSQL. The stored hash contains the parameters needed to verify a future password entry.
3. After logging out, use **Log in**. `POST /auth/login` looks up the password account by email and verifies the entered password against its saved hash. Successful registration and login both issue a new session.
4. In [auth.py](backend/app/auth.py), follow `issue_session` and `set_session_cookie`. The browser keeps a random session ID in an HttpOnly cookie. PostgreSQL stores a hash of that session ID, together with the user ID and expiration. When you refresh `/canvas`, `GET /api/me` uses the cookie to find your account.
5. **Log out** deletes the active session. After logout, `GET /api/me` returns `401`.

## Follow a hand gesture

[handTracking.js](frontend/src/handTracking.js) compares the index fingertip and its middle joint (landmarks 8 and 6) and does the same for the middle finger (12 and 10). Index up draws. Index and middle up let you hover over the palette at the bottom of the small camera preview to select a tool. [Painter.jsx](frontend/src/Painter.jsx) turns the index fingertip's normalized coordinates into canvas pixels.

## Optional Google sign-in

In Google Cloud, create a **Web application** OAuth client. Configure the consent screen and add your Google account as a test user if the app is in testing mode. Add the following exact **Authorized redirect URI**:

```text
http://localhost:5173/auth/google/callback
```

Put the client ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `backend/.env`, then restart FastAPI. The button appears once both are set. Google accounts use Google's stable subject ID, and password accounts use their email. Accounts from the two methods are independent even when their emails match. Google issues a JWT for its callback, and both methods use the same GestureCanvas session cookie after login. [Google’s web-server OAuth setup](https://developers.google.com/identity/protocols/oauth2/web-server#creatingcred).

For HTTPS deployment, serve the built frontend and proxy `/auth` and `/api` to FastAPI on the same origin. Update `APP_ORIGIN` and the Google callback URL. Keep PostgreSQL private and set the proxy to overwrite forwarded headers with the actual client address.

## Lesson Quizzes

After signing in, open **Lesson Quizzes**. Upload a text-based PDF or Word (.docx) lesson of up to 25 MB, choose the difficulty, then take the quiz. The app runs a second AI pass to check the answers against the lesson. Submit to see your score, explanations, and source quotes. Quizzes stay in the tab. With no topic, the app samples across long PDFs. Enter a topic to retrieve matching passages. Each model request uses a limited set of excerpts, and quiz citations retain the original page numbers.

Ollama is the default. Start it on the same computer as FastAPI, then run `ollama pull qwen2.5:7b` if that model is missing. Lesson text stays on that computer. Set `OLLAMA_QUIZ_MODEL` in `backend/.env` to select a different installed model.

To use OpenAI instead, set `QUIZ_PROVIDER=openai` and `OPENAI_API_KEY`, then restart FastAPI. With that setting, extracted text is sent to OpenAI.

To use [Groq](https://console.groq.com/docs/quickstart), set `QUIZ_PROVIDER=groq` and `GROQ_API_KEY` in `backend/.env`, then restart FastAPI. `GROQ_QUIZ_MODEL` defaults to `openai/gpt-oss-120b`. No storage setup or OpenAI key is required. GestureCanvas sends selected lesson excerpts to Groq, and its [free-tier limits](https://console.groq.com/docs/rate-limits) apply.

To use automatic fallback, set `QUIZ_PROVIDER=fallback`, `GROQ_API_KEY`, and `GEMINI_API_KEY` in `backend/.env`, then restart FastAPI. The app tries Groq, Gemini Flash-Lite, then local Ollama, retaining verified questions between providers. Missing hosted keys are skipped. Either hosted provider may receive selected lesson excerpts. Use `QUIZ_PROVIDER=ollama` for local-only processing. [Gemini setup](https://aistudio.google.com/docs/api-key)

**Authentication.** FastAPI sends the Groq key as a bearer token and the Gemini key in the `x-goog-api-key` header. Keys stay in server-side environment variables and out of the browser and Git.

**Rate limits and failures.** On a Groq rate limit, the app uses `Retry-After` for one bounded retry. If a provider fails or returns too few questions, the next provider can fill the gap. When generation ends, the app returns the questions that passed verification and shows any shortfall.

**Coverage and correctness.** The app samples across long PDFs or retrieves topic-matched passages and retains source page numbers. It rejects duplicate questions and invalid choices. A second pass answers each question without seeing the draft answer. A question passes only when both answers agree and the supporting quote appears in the cited passage.
