import os
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pwdlib import PasswordHash
from sqlalchemy import Column, Integer, String
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from database import Base, SessionLocal, engine
from schemas import Login, Register, Profile


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    name = Column(String(100), nullable=False)
    email = Column(String(320), nullable=False, unique=True)
    password_hash = Column(String(512), nullable=False)


router = APIRouter(prefix="/auth", tags=["Accounts"])
bearer = HTTPBearer(auto_error=False)
hasher = PasswordHash.recommended()
dummy_hash = hasher.hash("dummy for unknown email")
secret = os.getenv("JWT_SECRET", "")
if len(secret) < 32:
    raise RuntimeError("Run python setup_auth.py in backend first.")


def session():
    with SessionLocal() as db:
        yield db


def profile(user):
    return Profile(id=user.id, name=user.name, email=user.email)


@router.post("/register", response_model=Profile, status_code=201)
def register(data: Register, db: Session = Depends(session)):
    user = User(
        name=data.name,
        email=str(data.email).lower(),
        password_hash=hasher.hash(data.password.get_secret_value()),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Could not register this email.") from None
    db.refresh(user)
    return profile(user)


@router.post("/login")
def login(data: Login, db: Session = Depends(session)):
    user = db.query(User).filter_by(email=str(data.email).lower()).first()
    stored = user.password_hash if user else dummy_hash
    valid = hasher.verify(data.password.get_secret_value(), stored)
    if not valid or user is None:
        raise HTTPException(401, "Incorrect email or password.")
    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {"sub": str(user.id), "iat": now, "exp": now + timedelta(minutes=30)},
        secret, algorithm="HS256",
    )
    return {"access_token": token, "token_type": "bearer"}


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(session),
):
    error = HTTPException(401, "Please log in again.",
                          headers={"WWW-Authenticate": "Bearer"})
    if credentials is None:
        raise error
    try:
        payload = jwt.decode(
            credentials.credentials, secret, algorithms=["HS256"],
            options={"require": ["sub", "exp", "iat"]},
        )
        user_id = int(payload["sub"])
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise error from None
    user = db.get(User, user_id)
    if user is None:
        raise error
    return user


@router.get("/me", response_model=Profile)
def me(user: User = Depends(current_user)):
    return profile(user)
