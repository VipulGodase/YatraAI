"""YatraAI browser sessions and private saved places. Run once to create tables."""
from datetime import date, datetime, timedelta, timezone
from sqlalchemy import Date, UniqueConstraint
import os
import hashlib
import secrets
import time

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import Column, ForeignKey, Integer, String
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from auth import User, hasher, dummy_hash, profile, session
from database import Base, engine
from models import Place
from schemas import Login

COOKIE = "yatra_session"
LIFETIME = 7 * 24 * 60 * 60


class BrowserSession(Base):
    __tablename__ = "browser_sessions"
    digest = Column(String(64), primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    expires = Column(Integer, nullable=False, index=True)


class Favourite(Base):
    __tablename__ = "favourites"
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    place_id = Column(Integer, ForeignKey("places.id", ondelete="CASCADE"), primary_key=True)


class Visit(Base):
    __tablename__ = "visits"
    __table_args__ = (UniqueConstraint("user_id", "place_id", "visited_on"),)
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    place_id = Column(Integer, ForeignKey("places.id", ondelete="CASCADE"), nullable=False)
    visited_on = Column(Date, nullable=False)


def browser_only(request: Request, response: Response):
    # Vercel proxies /auth/web on the same origin. Browsers may omit
    # Origin for a same-origin GET. Keep writes restricted to an exact origin.
    allowed = {"http://localhost:5173", "http://127.0.0.1:5173"}
    production = os.getenv("FRONTEND_URL", "").strip().rstrip("/")
    if production.startswith("https://"):
        allowed.add(production)
    origin = request.headers.get("origin")
    same_read = (request.method == "GET" and origin is None
                 and request.headers.get("sec-fetch-site") in (None, "same-origin"))
    if (origin not in allowed and not same_read) or request.headers.get("x-yatra") != "web":
        raise HTTPException(403, "Use the YatraAI web app.")
    response.headers["Cache-Control"] = "no-store"


router = APIRouter(prefix="/auth/web", tags=["Saved places"], dependencies=[Depends(browser_only)])


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def existing(request, db):
    token = request.cookies.get(COOKIE)
    return db.get(BrowserSession, digest(token)) if token else None


def require_user(request: Request, db: Session = Depends(session)):
    record = existing(request, db)
    if not record or record.expires <= time.time():
        raise HTTPException(401, "Please log in again.")
    user = db.get(User, record.user_id)
    if not user:
        raise HTTPException(401, "Please log in again.")
    # A different tab may have switched accounts since this page was loaded.
    if request.method != "GET" and request.headers.get("x-account") != str(user.id):
        raise HTTPException(409, "Account changed. Refresh the page.")
    return user


def state(db, user):
    ids = db.query(Favourite.place_id).filter_by(user_id=user.id).order_by(Favourite.place_id)
    history = db.query(Visit).filter_by(user_id=user.id).order_by(Visit.visited_on.desc(), Visit.id.desc())
    return {"profile": profile(user), "saved": [row[0] for row in ids],
            "visits": [{"id": v.id, "place_id": v.place_id, "day": v.visited_on} for v in history]}


@router.post("/login")
def sign_in(data: Login, request: Request, response: Response, db: Session = Depends(session)):
    user = db.query(User).filter_by(email=str(data.email).lower()).first()
    valid = hasher.verify(data.password.get_secret_value(), user.password_hash if user else dummy_hash)
    if not valid or not user:
        raise HTTPException(401, "Incorrect email or password.")
    now = int(time.time())
    previous = existing(request, db)
    if previous:
        db.delete(previous)
        db.flush()
    db.query(BrowserSession).filter(BrowserSession.expires <= now).delete(synchronize_session=False)
    token = secrets.token_urlsafe(32)
    db.add(BrowserSession(digest=digest(token), user_id=user.id, expires=now+LIFETIME))
    db.commit()
    response.set_cookie(COOKIE, token, max_age=LIFETIME, httponly=True, samesite="strict",
                        secure=request.url.scheme == "https" or request.headers.get("origin", "").startswith("https://"), path="/auth/web")
    return state(db, user)


@router.get("/me")
def me(user: User = Depends(require_user), db: Session = Depends(session)):
    return state(db, user)


@router.post("/logout")
def sign_out(request: Request, response: Response, db: Session = Depends(session)):
    record = existing(request, db)
    if record:
        if request.headers.get("x-account") != str(record.user_id):
            raise HTTPException(409, "Account changed.")
        db.delete(record)
        db.commit()
    response.delete_cookie(COOKIE, path="/auth/web", samesite="strict", httponly=True)
    return {"ok": True}


@router.put("/favourites/{place_id}")
def save(place_id: int, user: User = Depends(require_user), db: Session = Depends(session)):
    if not db.get(Place, place_id):
        raise HTTPException(404, "Place missing from database.")
    key = (user.id, place_id)
    if not db.get(Favourite, key):
        db.add(Favourite(user_id=user.id, place_id=place_id))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            if not db.get(Favourite, key):
                raise
    return state(db, user)


@router.delete("/favourites/{place_id}")
def remove(place_id: int, user: User = Depends(require_user), db: Session = Depends(session)):
    db.query(Favourite).filter_by(user_id=user.id, place_id=place_id).delete()
    db.commit()
    return state(db, user)


@router.put("/visits/{place_id}/{day}")
def record_visit(place_id: int, day: date, user: User = Depends(require_user), db: Session = Depends(session)):
    today = datetime.now(timezone(timedelta(hours=5, minutes=30))).date()
    if day > today:
        raise HTTPException(422, "Choose today or an earlier date.")
    if not db.get(Place, place_id):
        raise HTTPException(404, "Unknown place.")
    key = dict(user_id=user.id, place_id=place_id, visited_on=day)
    if not db.query(Visit).filter_by(**key).first():
        db.add(Visit(**key))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            if not db.query(Visit).filter_by(**key).first():
                raise
    return state(db, user)


@router.delete("/visits/{visit_id}")
def remove_visit(visit_id: int, user: User = Depends(require_user), db: Session = Depends(session)):
    db.query(Visit).filter_by(user_id=user.id, id=visit_id).delete()
    db.commit()
    return state(db, user)


if __name__ == "__main__":
    Base.metadata.create_all(engine, tables=[BrowserSession.__table__, Favourite.__table__, Visit.__table__])
    print("Ready: browser_sessions, favourites and visits")
