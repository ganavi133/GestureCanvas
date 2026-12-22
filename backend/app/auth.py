import re
import hashlib
import secrets
from datetime import datetime, timedelta, timezone

import httpx
from authlib.integrations.base_client.errors import OAuthError
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse, Response
from joserfc.errors import JoseError
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from starlette.concurrency import run_in_threadpool

from .models import LoginSession, User

router = APIRouter()
SESSION_COOKIE = "gc_session"
SESSION_DURATION = timedelta(days=7)
AUTH_HEADERS = {"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"}


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def redirect(path: str) -> RedirectResponse:
    return RedirectResponse(path, status_code=303, headers=AUTH_HEADERS)


def issue_session(db, user_id: int, previous_token: str | None) -> str:
    token = secrets.token_urlsafe(32)
    if previous_token:
        db.execute(delete(LoginSession).where(LoginSession.token_hash == token_hash(previous_token)))
    db.add(LoginSession(
        token_hash=token_hash(token),
        user_id=user_id,
        expires_at=datetime.now(timezone.utc) + SESSION_DURATION,
    ))
    return token


def set_session_cookie(request: Request, response: Response, token: str) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=int(SESSION_DURATION.total_seconds()),
        httponly=True,
        secure=request.app.state.settings.secure_cookies,
        samesite="lax",
    )


def require_browser_origin(request: Request) -> None:
    if request.headers.get("origin") != request.app.state.settings.app_origin:
        raise HTTPException(403, "Invalid request origin", headers=AUTH_HEADERS)


def start_google_session(session_factory, claims, previous_token: str | None) -> str:
    user = insert(User).values(
        google_subject=claims["sub"],
        email=claims["email"],
        name=claims.get("name"),
    )
    user = user.on_conflict_do_update(
        index_elements=[User.google_subject],
        set_={"email": user.excluded.email, "name": user.excluded.name},
    ).returning(User.id)

    with session_factory.begin() as db:
        user_id = db.execute(user).scalar_one()
        return issue_session(db, user_id, previous_token)


@router.get("/api/auth/options")
def auth_options(request: Request):
    return JSONResponse(
        {"google": request.app.state.oauth.create_client("google") is not None},
        headers=AUTH_HEADERS,
    )


@router.get("/auth/google")
async def google_login(request: Request, next: str = "/"):
    google = request.app.state.oauth.create_client("google")
    if google is None:
        return redirect("/login?error=unconfigured")

    settings = request.app.state.settings
    allowed_pages = {"/classroom", "/canvas", "/quizzes", "/#try-a-stroke", "/canvas?lesson=plant", "/canvas?practice=gestures"}
    request.session["post_login_page"] = next if next in allowed_pages or re.fullmatch(r"/classroom\?room=[a-f0-9]{24}", next) else "/"
    try:
        response = await google.authorize_redirect(request, f"{settings.app_origin}/auth/google/callback")
    except (OAuthError, httpx.HTTPError):
        return redirect("/login?error=unavailable")
    response.headers.update(AUTH_HEADERS)
    return response


@router.get("/auth/google/callback")
async def google_callback(request: Request):
    google = request.app.state.oauth.create_client("google")
    if google is None:
        return redirect("/login?error=unconfigured")

    try:
        token = await google.authorize_access_token(request)
    except (OAuthError, JoseError, httpx.HTTPError):
        return redirect("/login?error=signin")

    # Authlib puts the claims from the validated ID token in userinfo.
    claims = token.get("userinfo")
    if not token.get("id_token") or not claims or not claims.get("sub") or not claims.get("email"):
        return redirect("/login?error=signin")

    post_login_page = request.session.get("post_login_page", "/")
    request.session.clear()
    session_token = await run_in_threadpool(
        start_google_session, request.app.state.db, claims, request.cookies.get(SESSION_COOKIE)
    )
    response = redirect(post_login_page)
    set_session_cookie(request, response, session_token)
    return response


def signed_in_user(request: Request) -> User:
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        query = (
            select(User)
            .join(LoginSession)
            .where(
                LoginSession.token_hash == token_hash(token),
                LoginSession.expires_at > datetime.now(timezone.utc),
            )
        )
        with request.app.state.db() as db:
            user = db.scalar(query)
            if user:
                return user
    raise HTTPException(401, "Sign-in required", headers=AUTH_HEADERS)


@router.get("/api/me")
def current_user(user: User = Depends(signed_in_user)):
    return JSONResponse(
        {"id": user.id, "email": user.email, "name": user.name}, headers=AUTH_HEADERS
    )


@router.post("/auth/logout", status_code=204, dependencies=[Depends(require_browser_origin)])
def logout(request: Request):
    settings = request.app.state.settings
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        with request.app.state.db.begin() as db:
            db.execute(delete(LoginSession).where(LoginSession.token_hash == token_hash(token)))

    response = Response(status_code=204, headers=AUTH_HEADERS)
    response.delete_cookie(SESSION_COOKIE, httponly=True, secure=settings.secure_cookies, samesite="lax")
    return response
