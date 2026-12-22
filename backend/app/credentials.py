import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field, SecretStr, field_validator
from pwdlib import PasswordHash
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert

from .auth import (
    AUTH_HEADERS,
    SESSION_COOKIE,
    issue_session,
    require_browser_origin,
    set_session_cookie,
    token_hash,
)
from .models import PasswordAttempt, User

router = APIRouter(dependencies=[Depends(require_browser_origin)])
password_hasher = PasswordHash.recommended()
dummy_hash = password_hasher.hash(secrets.token_urlsafe(32))
ATTEMPT_WINDOW = timedelta(minutes=5)


class LoginForm(BaseModel):
    email: EmailStr
    password: SecretStr = Field(min_length=1, max_length=128)


class SignupForm(LoginForm):
    name: str = Field(min_length=1, max_length=100)
    password: SecretStr = Field(min_length=15, max_length=128)

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value):
        return value.strip() if isinstance(value, str) else value


def check_attempts(request: Request, action: str, limit: int, email: str | None = None) -> None:
    # PostgreSQL counts requests consistently across backend workers.
    now = datetime.now(timezone.utc)
    address = request.client.host if request.client else "unknown"
    buckets = [(f"{action}:address:{address}", limit)]
    if email is not None:
        buckets.append((f"{action}:email:{email}", 10))

    allowed = True
    with request.app.state.db.begin() as db:
        db.execute(delete(PasswordAttempt).where(PasswordAttempt.expires_at <= now))
        for key, ceiling in buckets:
            attempt = insert(PasswordAttempt).values(
                key=token_hash(key), count=1, expires_at=now + ATTEMPT_WINDOW
            )
            attempt = attempt.on_conflict_do_update(
                index_elements=[PasswordAttempt.key],
                set_={"count": func.least(PasswordAttempt.count + 1, ceiling + 1)},
            ).returning(PasswordAttempt.count)
            if db.execute(attempt).scalar_one() > ceiling:
                allowed = False

    if not allowed:
        raise HTTPException(
            429, "Too many attempts. Try again in a few minutes.",
            headers={**AUTH_HEADERS, "Retry-After": str(int(ATTEMPT_WINDOW.total_seconds()))},
        )


def login_response(request: Request, token: str) -> Response:
    response = Response(status_code=204, headers=AUTH_HEADERS)
    set_session_cookie(request, response, token)
    return response


@router.post("/auth/signup", status_code=204)
def signup(request: Request, form: SignupForm):
    check_attempts(request, "signup", 8)
    email = form.email.lower()
    password_hash = password_hasher.hash(form.password.get_secret_value())
    statement = (
        insert(User)
        .values(email=email, name=form.name, password_hash=password_hash)
        .on_conflict_do_nothing()
        .returning(User.id)
    )
    with request.app.state.db.begin() as db:
        user_id = db.execute(statement).scalar_one_or_none()
        if user_id is None:
            raise HTTPException(409, "Unable to create an account. Try logging in.", headers=AUTH_HEADERS)
        token = issue_session(db, user_id, request.cookies.get(SESSION_COOKIE))
    return login_response(request, token)


@router.post("/auth/login", status_code=204)
def login(request: Request, form: LoginForm):
    email = form.email.lower()
    check_attempts(request, "login", 30, email)
    with request.app.state.db() as db:
        account = db.execute(
            select(User.id, User.password_hash).where(
                func.lower(User.email) == email, User.password_hash.is_not(None)
            )
        ).one_or_none()

    # A missing account still performs an Argon2 check before returning the same error.
    saved_hash = account.password_hash if account else dummy_hash
    verified = password_hasher.verify(form.password.get_secret_value(), saved_hash)
    if not verified or account is None:
        raise HTTPException(401, "Email or password is incorrect.", headers=AUTH_HEADERS)
    with request.app.state.db.begin() as db:
        token = issue_session(db, account.id, request.cookies.get(SESSION_COOKIE))
    return login_response(request, token)
