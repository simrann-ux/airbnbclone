"""Request/response contracts. Public dates always use YYYY-MM-DD."""

import re
from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, HttpUrl, field_validator

CATEGORIES = ("Beachfront", "Cabins", "Amazing views", "Countryside", "Design", "Luxe", "Pools")
Category = Literal["Beachfront", "Cabins", "Amazing views", "Countryside", "Design", "Luxe", "Pools"]


def parse_iso_date(value):
    if isinstance(value, date):
        return value
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError("Use a date in YYYY-MM-DD format")
    return value


ISODate = Annotated[date, BeforeValidator(parse_iso_date)]
Money = Annotated[float, Field(ge=0, le=10_000_000, allow_inf_nan=False)]


class InputModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ListingCreate(InputModel):
    title: str = Field(min_length=3, max_length=140)
    description: str = Field(default="A thoughtfully designed home for your next getaway.", min_length=10, max_length=10000)
    city: str = Field(min_length=2, max_length=100)
    state: str = Field(default="", max_length=100)
    country: str = Field(default="India", min_length=2, max_length=100)
    location: str = Field(default="", max_length=200)
    category: Category = "Design"
    property_type: str = Field(default="Villa", min_length=2, max_length=60)
    price_per_night: float = Field(gt=0, le=10_000_000, allow_inf_nan=False)
    cleaning_fee: Money = 0
    service_fee_percent: float = Field(default=12, ge=0, le=100, allow_inf_nan=False)
    max_guests: int = Field(default=4, ge=1, le=64)
    bedrooms: int = Field(default=2, ge=0, le=50)
    beds: int = Field(default=2, ge=1, le=100)
    bathrooms: float = Field(default=2, ge=0.5, le=50, allow_inf_nan=False)
    amenities: list[str] = Field(default_factory=list, max_length=50)
    photos: list[str] = Field(min_length=1, max_length=20)
    latitude: float = Field(default=20.5937, ge=-90, le=90, allow_inf_nan=False)
    longitude: float = Field(default=78.9629, ge=-180, le=180, allow_inf_nan=False)

    @field_validator("amenities")
    @classmethod
    def clean_amenities(cls, values):
        cleaned = list(dict.fromkeys(value.strip() for value in values))
        if any(not value or len(value) > 80 for value in cleaned):
            raise ValueError("Amenities must contain 1–80 characters")
        return cleaned

    @field_validator("photos")
    @classmethod
    def validate_photos(cls, values):
        for value in values:
            HttpUrl(value)
            if len(value) > 2000:
                raise ValueError("Photo URLs must be at most 2000 characters")
        return list(dict.fromkeys(values))


class ListingPatch(InputModel):
    # All supplied fields are revalidated against ListingCreate after merging.
    title: str | None = None
    description: str | None = None
    city: str | None = None
    state: str | None = None
    country: str | None = None
    location: str | None = None
    category: str | None = None
    property_type: str | None = None
    price_per_night: float | None = None
    cleaning_fee: float | None = None
    service_fee_percent: float | None = None
    max_guests: int | None = None
    bedrooms: int | None = None
    beds: int | None = None
    bathrooms: float | None = None
    amenities: list[str] | None = None
    photos: list[str] | None = None
    latitude: float | None = None
    longitude: float | None = None


class QuoteInput(InputModel):
    listing_id: int = Field(gt=0)
    check_in: ISODate
    check_out: ISODate
    guests: int = Field(default=1, ge=1, le=64)


class BookingInput(QuoteInput):
    payment_method: str | None = Field(default=None, min_length=2, max_length=60)


class User(BaseModel):
    id: int
    name: str
    avatar: str
    is_host: bool
    joined_year: int
    about: str


class Listing(BaseModel):
    id: int
    host_id: int
    title: str
    description: str
    city: str
    state: str
    country: str
    location: str
    category: str
    property_type: str
    price_per_night: float
    cleaning_fee: float
    service_fee_percent: float
    max_guests: int
    bedrooms: int
    beds: int
    bathrooms: float
    amenities: list[str]
    photos: list[str]
    rating: float
    review_count: int
    is_guest_favorite: bool
    is_superhost: bool
    latitude: float
    longitude: float


class Review(BaseModel):
    id: int
    user_name: str
    avatar: str
    rating: float
    comment: str
    created_at: str


class ListingDetail(Listing):
    host: User
    reviews: list[Review]
    unavailable_dates: list[str]


class ListingPage(BaseModel):
    items: list[Listing]
    total: int
    page: int
    pages: int


class Quote(BaseModel):
    nights: int
    nightly_rate: float
    subtotal: float
    cleaning_fee: float
    service_fee: float
    total: float
    currency: Literal["INR"] = "INR"


class Booking(BaseModel):
    id: int
    listing_id: int
    user_id: int
    check_in: str
    check_out: str
    guests: int
    nights: int
    subtotal: float
    cleaning_fee: float
    service_fee: float
    total: float
    status: Literal["confirmed", "cancelled"]
    confirmation_code: str
    created_at: str
    listing: Listing
    guest_name: str
