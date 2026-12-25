import os
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy import create_engine, URL, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker, declarative_base

# Load environment variables
load_dotenv(Path(__file__).with_name(".env"))

# Get cloud database connection string
cloud_url = os.getenv("DATABASE_URL")

# Connect to Neon if DATABASE_URL is available
if cloud_url:
    DATABASE_URL = make_url(cloud_url).set(
        drivername="postgresql+psycopg"
    )
    database_type = "Cloud PostgreSQL"

# Otherwise use local PostgreSQL
else:
    DATABASE_URL = URL.create(
        drivername="postgresql+psycopg",
        username=os.getenv("DB_USER"),
        password=os.getenv("DB_PASSWORD"),
        host=os.getenv("DB_HOST"),
        port=int(os.getenv("DB_PORT", "5432")),
        database=os.getenv("DB_NAME")
    )
    database_type = "Local PostgreSQL"

# Create database engine
engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_recycle=300
)

# Create database sessions
SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False
)

# Base class for database tables
Base = declarative_base()

# Test database connection
if __name__ == "__main__":
    try:
        with engine.connect() as connection:
            result = connection.execute(
                text("SELECT current_database()")
            )

            print("Database connected successfully!")
            print("Connection type:", database_type)
            print("Database name:", result.scalar())

    except Exception as error:
        print("Database connection failed!")
        print("Error type:", type(error).__name__)