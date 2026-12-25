from auth import router as auth_router
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from database import SessionLocal
from models import Place
import math

app = FastAPI()
app.include_router(auth_router)         

# Connect React with FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Database connection
def get_db():
    db = SessionLocal()

    try:
        yield db

    finally:
        db.close()


# User location model
class UserLocation(BaseModel):

    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


# Haversine algorithm
def calculate_distance(lat1, lon1, lat2, lon2):

    R = 6371

    lat1 = math.radians(lat1)
    lon1 = math.radians(lon1)

    lat2 = math.radians(lat2)
    lon2 = math.radians(lon2)

    dlat = lat2 - lat1
    dlon = lon2 - lon1

    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1)
        * math.cos(lat2)
        * math.sin(dlon / 2) ** 2
    )

    a = max(0, min(1, a))

    c = 2 * math.atan2(
        math.sqrt(a),
        math.sqrt(1 - a)
    )

    return R * c


# Home API
@app.get("/")
def home():

    return {
        "message": "Welcome to YatraAI"
    }


# Fetch all places from PostgreSQL
@app.get("/places")
def get_places(db: Session = Depends(get_db)):

    places = db.query(Place).order_by(Place.id).all()

    return places


# Fetch nearby places from PostgreSQL
@app.post("/nearby")
def get_nearby_places(
    user: UserLocation,
    db: Session = Depends(get_db)
):

    places = db.query(Place).all()

    nearby_places = []

    for place in places:

        distance = calculate_distance(
            user.latitude,
            user.longitude,
            place.latitude,
            place.longitude
        )

        nearby_places.append({

            "id": place.id,

            "name": place.name,

            "city": place.city,

            "category": place.category,

            "latitude": place.latitude,

            "longitude": place.longitude,

            "description": place.description,

            "distance": distance

        })

    # Sort nearest to farthest
    nearby_places.sort(
        key=lambda place: place["distance"]
    )

    # Round distance to two decimal places
    for place in nearby_places:

        place["distance"] = round(
            place["distance"], 2
        )

    return nearby_places    

from collections_api import router as collections_router

app.include_router(collections_router)

from recommendations import router as recommendations_router

app.include_router(recommendations_router)

from history_guide import router as guide_router

app.include_router(guide_router)

from itinerary import router as itinerary_router

app.include_router(itinerary_router)

