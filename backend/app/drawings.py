import base64
import binascii

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select

from .auth import AUTH_HEADERS, require_browser_origin, signed_in_user
from .models import Drawing, User

router = APIRouter(prefix="/api/drawings")


class DrawingInput(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    png: str = Field(max_length=4_194_304)


@router.get("")
def list_drawings(request: Request, response: Response, user: User = Depends(signed_in_user)):
    response.headers.update(AUTH_HEADERS)
    with request.app.state.db() as db:
        rows = db.execute(
            select(Drawing.id, Drawing.title).where(Drawing.owner_id == user.id).order_by(Drawing.id.desc())
        )
        return [dict(row._mapping) for row in rows]


@router.post("", status_code=201, dependencies=[Depends(require_browser_origin)])
def save_drawing(data: DrawingInput, request: Request, response: Response, user: User = Depends(signed_in_user)):
    try:
        png = base64.b64decode(data.png, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(422, "Invalid PNG")
    if not png.startswith(b"\x89PNG\r\n\x1a\n") or not data.title.strip():
        raise HTTPException(422, "A title and PNG are required")
    with request.app.state.db.begin() as db:
        drawing = Drawing(owner_id=user.id, title=data.title.strip(), png=png)
        db.add(drawing)
        db.flush()
        result = {"id": drawing.id, "title": drawing.title}
    response.headers.update(AUTH_HEADERS)
    return result


@router.get("/{drawing_id}")
def read_drawing(drawing_id: int, request: Request, user: User = Depends(signed_in_user)):
    with request.app.state.db() as db:
        png = db.scalar(select(Drawing.png).where(Drawing.id == drawing_id, Drawing.owner_id == user.id))
    if png is None:
        raise HTTPException(404, "Drawing not found", headers=AUTH_HEADERS)
    return Response(png, media_type="image/png", headers={**AUTH_HEADERS, "X-Content-Type-Options": "nosniff"})
