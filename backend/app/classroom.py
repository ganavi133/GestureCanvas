import base64
import binascii
import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request, Response
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from .auth import AUTH_HEADERS, require_browser_origin, signed_in_user
from .models import ClassroomRoom, ClassroomSubmission, User

router = APIRouter(prefix="/api/classroom")
RoomCode = Annotated[str, Path(pattern=r"^[a-f0-9]{24}$")]


class RoomInput(BaseModel):
    prompt: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]


class SubmissionInput(BaseModel):
    png: str = Field(max_length=4_194_304)


@router.post("", status_code=201, dependencies=[Depends(require_browser_origin)])
def create_room(data: RoomInput, request: Request, response: Response, user: User = Depends(signed_in_user)):
    code = secrets.token_hex(12)
    with request.app.state.db.begin() as db:
        db.add(ClassroomRoom(code=code, owner_id=user.id, prompt=data.prompt))
    response.headers.update(AUTH_HEADERS)
    return {"code": code}


@router.get("/{code}")
def read_room(
    code: RoomCode,
    request: Request,
    response: Response,
    user: User = Depends(signed_in_user),
    after: Annotated[int, Query(ge=0, le=2_147_483_647)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
):
    response.headers.update(AUTH_HEADERS)
    with request.app.state.db() as db:
        room = db.get(ClassroomRoom, code)
        if room is None:
            raise HTTPException(404, "Classroom not found", headers=AUTH_HEADERS)
        host = room.owner_id == user.id
        if host:
            rows = db.execute(
                select(User.id, User.name, ClassroomSubmission.version)
                .join(ClassroomSubmission, ClassroomSubmission.student_id == User.id)
                .where(ClassroomSubmission.room_code == code, ClassroomSubmission.student_id > after)
                .order_by(ClassroomSubmission.student_id)
                .limit(limit + 1)
            ).all()
            submissions = [
                {"id": row.id, "name": row.name or f"Student {row.id}", "version": row.version}
                for row in rows[:limit]
            ]
            next_cursor = submissions[-1]["id"] if len(rows) > limit else None
            return {"prompt": room.prompt, "host": True, "submissions": submissions, "next_cursor": next_cursor}
        submitted = db.get(ClassroomSubmission, (code, user.id)) is not None
        return {"prompt": room.prompt, "host": False, "submitted": submitted}


@router.put("/{code}/submission", status_code=204, dependencies=[Depends(require_browser_origin)])
def submit_board(code: RoomCode, data: SubmissionInput, request: Request, user: User = Depends(signed_in_user)):
    try:
        png = base64.b64decode(data.png, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(422, "Invalid PNG")
    if not png.startswith(b"\x89PNG\r\n\x1a\n"):
        raise HTTPException(422, "Invalid PNG")
    with request.app.state.db.begin() as db:
        room = db.get(ClassroomRoom, code)
        if room is None:
            raise HTTPException(404, "Classroom not found", headers=AUTH_HEADERS)
        if room.owner_id == user.id:
            raise HTTPException(403, "Only students submit boards")
        statement = insert(ClassroomSubmission).values(room_code=code, student_id=user.id, png=png)
        db.execute(statement.on_conflict_do_update(
            index_elements=[ClassroomSubmission.room_code, ClassroomSubmission.student_id],
            set_={"png": statement.excluded.png, "version": ClassroomSubmission.version + 1},
        ))
    return Response(status_code=204, headers=AUTH_HEADERS)


@router.get("/{code}/submissions/{student_id}")
def read_submission(code: RoomCode, student_id: int, request: Request, user: User = Depends(signed_in_user)):
    with request.app.state.db() as db:
        png = db.scalar(
            select(ClassroomSubmission.png)
            .join(ClassroomRoom, ClassroomRoom.code == ClassroomSubmission.room_code)
            .where(ClassroomRoom.code == code, ClassroomRoom.owner_id == user.id, ClassroomSubmission.student_id == student_id)
        )
    if png is None:
        raise HTTPException(404, "Submission not found", headers=AUTH_HEADERS)
    return Response(png, media_type="image/png", headers={**AUTH_HEADERS, "X-Content-Type-Options": "nosniff"})
