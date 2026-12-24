from pathlib import Path
import secrets
from dotenv import dotenv_values


def setup():
    path = Path(__file__).with_name(".env")
    if not path.is_file():
        raise SystemExit("Missing backend/.env. Check your database settings.")
    values = dotenv_values(path)
    if "JWT_SECRET" not in values:
        with path.open("a", encoding="utf-8") as file:
            file.write("\nJWT_SECRET=" + secrets.token_hex(32) + "\n")
    elif len(values["JWT_SECRET"] or "") < 32:
        raise SystemExit("JWT_SECRET is too short. Remove only that line and rerun setup.")
    from auth import User, engine
    User.__table__.create(bind=engine, checkfirst=True)
    print("Users table ready.")


if __name__ == "__main__":
    setup()
