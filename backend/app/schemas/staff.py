from datetime import date, datetime
from typing import Annotated

from pydantic import Field, StringConstraints, field_validator, model_validator

from app.schemas.common import CamelModel, text
from app.schemas.files import FileInfo

Email = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=254, pattern=r"^([^@\s]+@[^@\s]+\.[^@\s]+)?$")
]
AadharNumber = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^(\d{12})?$")]

class StaffBase(CamelModel):
    # Every detail is optional for now: what is left out is stored empty
    name: text(max_length=200) = ""
    staff_id: text(max_length=50) | None = None
    department: text(max_length=100) = ""
    designation: text(max_length=150) = ""
    date_of_birth: date | None = None
    date_of_joining: date | None = None
    email: Email = ""
    contact_number: text(max_length=30) = ""
    address: text(max_length=2000) = ""
    aadhar_number: AadharNumber = ""

    @field_validator("staff_id")
    @classmethod
    def _no_empty_id(cls, value: str | None) -> str | None:
        return value or None

    @field_validator("date_of_birth")
    @classmethod
    def _born_in_the_past(cls, value: date | None) -> date | None:
        if value and value > date.today():
            raise ValueError("Date of birth can't be in the future")
        return value

    @model_validator(mode="after")
    def _joined_after_birth(self):
        if self.date_of_joining and self.date_of_birth and self.date_of_joining < self.date_of_birth:
            raise ValueError("Date of joining can't be before the date of birth")
        return self


class StaffCreate(StaffBase):
    #: Optional; when given it must be at least 8 characters
    password: str | None = Field(default=None, max_length=128)

    @field_validator("password")
    @classmethod
    def _password_rules(cls, value: str | None) -> str | None:
        if value in (None, ""):
            return None
        if len(value) < 8:
            raise ValueError("Password must be at least 8 characters")
        return value


class StaffUpdate(StaffBase):
    #: Leave out (or empty) to keep the current password
    password: str | None = Field(default=None, max_length=128)

    @field_validator("password")
    @classmethod
    def _password_rules(cls, value: str | None) -> str | None:
        if value in (None, ""):
            return None
        if len(value) < 8:
            raise ValueError("Password must be at least 8 characters")
        return value


class StaffOut(StaffBase):
    id: int
    #: Always the (lower-cased) email. The password is never returned.
    username: str | None = None
    created_at: datetime
    #: Uploaded files by kind: photo, aadharCard
    files: dict[str, FileInfo] = {}
    missing_files: list[str] = []
