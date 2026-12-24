"""Run from the YatraAI backend with python seed_landmarks.py."""
import json
from pathlib import Path
from database import SessionLocal
from models import Place


def seed():
    path = Path(__file__).resolve().parent / "pune_landmarks.json"
    rows = json.loads(path.read_text(encoding="utf-8"))
    with SessionLocal() as db, db.begin():
        existing = {
            (name.strip().casefold(), city.strip().casefold())
            for name, city in db.query(Place.name, Place.city).all()
        }
        added = 0
        for row in rows:
            key = (row["name"].strip().casefold(), row["city"].strip().casefold())
            if key in existing:
                continue
            db.add(Place(**row))
            existing.add(key)
            added += 1
        db.flush()
        total = db.query(Place).count()
    print(f"Added {added} | Skipped {len(rows)-added} | Total {total}")


if __name__ == "__main__":
    seed()
