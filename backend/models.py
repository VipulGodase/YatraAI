from sqlalchemy import Column, Integer, String, Float
from database import Base, engine

class Place(Base):

    __tablename__ = "places"

    id = Column(Integer, primary_key=True)

    name = Column(String(150), nullable=False)

    city = Column(String(100), nullable=False)

    category = Column(String(100), nullable=False)

    latitude = Column(Float, nullable=False)

    longitude = Column(Float, nullable=False)

    description = Column(String(1000))


# Create tables in PostgreSQL
if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)

    print("Places table created successfully!")