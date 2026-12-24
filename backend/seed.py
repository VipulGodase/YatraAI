from database import SessionLocal
from models import Place

# Create database session
db = SessionLocal()

# Tourist destinations
places = [

    Place(
        name="Shaniwar Wada",
        city="Pune",
        category="Historical",
        latitude=18.519075,
        longitude=73.855450,
        description="A historical fortification and former residence of the Peshwas."
    ),

    Place(
        name="Sinhagad Fort",
        city="Pune",
        category="Fort",
        latitude=18.365664,
        longitude=73.755269,
        description="A historic hill fort famous for its Maratha history and mountain views."
    ),

    Place(
        name="Aga Khan Palace",
        city="Pune",
        category="Historical",
        latitude=18.5523,
        longitude=73.9015,
        description="A historic palace associated with Mahatma Gandhi and India's freedom struggle."
    )

]

try:

    for place in places:

        # Check whether the place already exists
        existing_place = db.query(Place).filter(
            Place.name == place.name,
            Place.city == place.city
        ).first()

        if not existing_place:

            db.add(place)

            print(f"Adding {place.name}")

        else:

            print(f"{place.name} already exists")

    # Save changes permanently
    db.commit()

    print("Tourist places saved successfully!")

except Exception as e:

    db.rollback()

    print("Error:", e)

finally:

    db.close()