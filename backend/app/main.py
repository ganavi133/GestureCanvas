import os
from pathlib import Path

from authlib.integrations.starlette_client import OAuth
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.middleware.sessions import SessionMiddleware

from .auth import AUTH_HEADERS, router
from .classroom import router as classroom_router
from .config import Settings
from .credentials import router as credentials_router
from .drawings import router as drawings_router
from .db import create_session_factory
from .quizzes import router as quizzes_router


def create_app() -> FastAPI:
    settings = Settings()
    app = FastAPI(title="GestureCanvas")
    app.state.settings = settings
    app.state.db = create_session_factory(settings.database_url)
    app.state.oauth = OAuth()

    if settings.google_client_id and settings.google_client_secret:
        app.state.oauth.register(
            name="google",
            client_id=settings.google_client_id,
            client_secret=settings.google_client_secret.get_secret_value(),
            server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
            client_kwargs={"scope": "openid email profile", "code_challenge_method": "S256"},
        )

    # This short-lived signed cookie holds the OAuth state, nonce, and PKCE verifier.
    # The app issues its own session cookie after verifying Google's identity token.
    app.add_middleware(
        SessionMiddleware,
        secret_key=settings.oauth_state_secret.get_secret_value(),
        session_cookie="gc_oauth_state",
        max_age=600,
        path="/auth/google",
        same_site="lax",
        https_only=settings.secure_cookies,
    )
    app.include_router(router)
    app.include_router(credentials_router)
    app.include_router(drawings_router)
    app.include_router(classroom_router)
    app.include_router(quizzes_router)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_request, _error):
        # Validation errors can contain raw submitted values, including passwords.
        return JSONResponse(
            {"detail": "Check the information you entered and try again."},
            status_code=422,
            headers=AUTH_HEADERS,
        )

    if web_root := os.getenv("GESTURECANVAS_WEB_ROOT"):
        root = Path(web_root).resolve(strict=True)

        async def homepage():
            return FileResponse(root / "index.html", headers={"Cache-Control": "no-cache"})

        for route in ("/", "/login", "/signup", "/canvas", "/classroom", "/quizzes"):
            app.add_api_route(route, homepage, methods=["GET"], include_in_schema=False)
        app.mount("/", StaticFiles(directory=root), name="website")

    return app
