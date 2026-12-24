from pydantic import BaseModel, EmailStr, Field, SecretStr, field_validator


class Login(BaseModel):
    email: EmailStr
    password: SecretStr = Field(min_length=15, max_length=128)


class Register(Login):
    name: str = Field(min_length=1, max_length=100)

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value):
        return value.strip() if isinstance(value, str) else value


class Profile(BaseModel):
    id: int
    name: str
    email: EmailStr
