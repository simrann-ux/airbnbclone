"""FastAPI application for the educational Airbnb clone."""

import json
import math
import os
import sqlite3
import uuid
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from .database import connect, initialize, transaction
from .schemas import (
    Booking, BookingInput, ISODate, Listing, ListingCreate, ListingDetail,
    ListingPage, ListingPatch, Quote, QuoteInput, User,
)


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def listing_dict(row):
    data = dict(row)
    data.pop("deleted_at", None)
    data["photos"] = json.loads(data["photos"])
    data["amenities"] = json.loads(data["amenities"])
    data["is_superhost"] = bool(data["is_superhost"])
    data["is_guest_favorite"] = bool(data["is_guest_favorite"])
    return data


def user_dict(row):
    data = dict(row)
    data["is_host"] = bool(data["is_host"])
    return data


def get_listing(db, listing_id, *, include_deleted=False):
    sql = "SELECT * FROM listings WHERE id = ?"
    if not include_deleted:
        sql += " AND deleted_at IS NULL"
    listing = db.execute(sql, (listing_id,)).fetchone()
    if listing is None:
        raise HTTPException(404, "Listing not found")
    return listing


def booking_dict(db, row):
    data = dict(row)
    data.pop("payment_method", None)
    data["listing"] = listing_dict(get_listing(db, data["listing_id"], include_deleted=True))
    data["guest_name"] = db.execute("SELECT name FROM users WHERE id = ?", (data["user_id"],)).fetchone()[0]
    return data


def validate_dates(check_in, check_out):
    if check_in < date.today():
        raise HTTPException(400, "Check-in cannot be in the past")
    if check_out <= check_in:
        raise HTTPException(400, "Check-out must be after check-in")
    if (check_out - check_in).days > 365:
        raise HTTPException(400, "A stay cannot exceed 365 nights")


def assert_available(db, listing, check_in, check_out, guests):
    validate_dates(check_in, check_out)
    if guests > listing["max_guests"]:
        raise HTTPException(400, f"This home accommodates up to {listing['max_guests']} guests")
    conflict = db.execute(
        """SELECT id FROM bookings WHERE listing_id = ? AND status = 'confirmed'
           AND check_in < ? AND check_out > ? LIMIT 1""",
        (listing["id"], check_out.isoformat(), check_in.isoformat()),
    ).fetchone()
    if conflict:
        raise HTTPException(409, "These dates are no longer available. Please choose another stay.")


def quote_for(listing, check_in, check_out):
    nights = (check_out - check_in).days
    cents = Decimal("0.01")
    nightly = Decimal(str(listing["price_per_night"])).quantize(cents, rounding=ROUND_HALF_UP)
    subtotal = (nightly * nights).quantize(cents, rounding=ROUND_HALF_UP)
    cleaning = Decimal(str(listing["cleaning_fee"])).quantize(cents, rounding=ROUND_HALF_UP)
    service = (subtotal * Decimal(str(listing["service_fee_percent"])) / 100).quantize(cents, rounding=ROUND_HALF_UP)
    return {
        "nights": nights, "nightly_rate": float(nightly), "subtotal": float(subtotal),
        "cleaning_fee": float(cleaning), "service_fee": float(service),
        "total": float(subtotal + cleaning + service), "currency": "INR",
    }


def normalized_listing(payload: ListingCreate):
    data = payload.model_dump()
    if not data["location"]:
        data["location"] = ", ".join(filter(None, [data["city"], data["state"]]))
    for field in ("price_per_night", "cleaning_fee"):
        data[field] = float(Decimal(str(data[field])).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
    if data["price_per_night"] <= 0:
        raise HTTPException(422, "Nightly price must be at least ₹0.01")
    data["photos"] = json.dumps(data["photos"])
    data["amenities"] = json.dumps(data["amenities"])
    return data


def validation_detail(errors):
    return "; ".join(
        f"{'.'.join(str(part) for part in error['loc'] if part not in ('body', 'query'))}: {error['msg']}"
        for error in errors
    )


def create_app(database_path=None, *, seed=True):
    @asynccontextmanager
    async def lifespan(application):
        application.state.database_path = initialize(database_path, seed=seed)
        yield

    application = FastAPI(
        title="Airbnb educational clone API",
        version="1.0.0",
        description="A local, INR-priced home-sharing demo. X-User-Id selects a seeded user; this is not production authentication.",
        lifespan=lifespan,
    )
    origins = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001")
    application.add_middleware(
        CORSMiddleware,
        allow_origins=[origin.strip() for origin in origins.split(",") if origin.strip()],
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-User-Id"],
        allow_credentials=False,
    )

    @application.exception_handler(RequestValidationError)
    async def request_validation_handler(request, exc):
        return JSONResponse(status_code=422, content={"detail": validation_detail(exc.errors())})

    @application.exception_handler(ValidationError)
    async def validation_handler(request, exc):
        return JSONResponse(status_code=422, content={"detail": validation_detail(exc.errors())})

    @application.exception_handler(sqlite3.IntegrityError)
    async def integrity_handler(request, exc):
        detail = "These dates are no longer available. Please choose another stay." if "booking_overlap" in str(exc) else "This change conflicts with an existing record"
        return JSONResponse(status_code=409, content={"detail": detail})

    @application.exception_handler(sqlite3.OperationalError)
    async def database_handler(request, exc):
        if "locked" in str(exc).lower() or "busy" in str(exc).lower():
            return JSONResponse(status_code=503, content={"detail": "The booking service is busy. Please try again."}, headers={"Retry-After": "1"})
        return JSONResponse(status_code=500, content={"detail": "The database could not complete this request"})

    def database(request: Request):
        connection = connect(request.app.state.database_path)
        try:
            yield connection
        finally:
            connection.close()

    DB = Annotated[sqlite3.Connection, Depends(database)]

    def current_user(db: DB, x_user_id: Annotated[int, Header()] = 1):
        user = db.execute("SELECT * FROM users WHERE id = ?", (x_user_id,)).fetchone()
        if not user:
            raise HTTPException(401, "Unknown user. Use X-User-Id to select a demo user.")
        return user

    CurrentUser = Annotated[sqlite3.Row, Depends(current_user)]

    @application.get("/api/health")
    def health(db: DB):
        db.execute("SELECT 1")
        return {"status": "ok", "database": "connected"}

    @application.get("/api/users", response_model=list[User])
    def users(db: DB):
        return [user_dict(row) for row in db.execute("SELECT * FROM users ORDER BY id")]

    @application.get("/api/me", response_model=User)
    def me(user: CurrentUser):
        return user_dict(user)

    @application.get("/api/listings", response_model=ListingPage)
    def listings(
        db: DB,
        location: str | None = Query(default=None, max_length=200),
        check_in: ISODate | None = None,
        check_out: ISODate | None = None,
        guests: int | None = Query(default=None, ge=1, le=64),
        category: str | None = None,
        min_price: float | None = Query(default=None, ge=0, allow_inf_nan=False),
        max_price: float | None = Query(default=None, ge=0, allow_inf_nan=False),
        property_type: str | None = None,
        amenities: str | None = Query(default=None, max_length=4000),
        page: int = Query(default=1, ge=1),
        limit: int = Query(default=12, ge=1, le=100),
        sort: Literal["recommended", "price_asc", "price_desc", "rating"] = "recommended",
    ):
        if bool(check_in) != bool(check_out):
            raise HTTPException(400, "Provide both check_in and check_out")
        if check_in and check_out:
            validate_dates(check_in, check_out)
        if min_price is not None and max_price is not None and min_price > max_price:
            raise HTTPException(400, "min_price cannot exceed max_price")
        conditions, params = ["l.deleted_at IS NULL"], []
        if location and location.strip():
            # instr makes %, _ and quotes literal search characters, not SQL wildcards.
            conditions.append("instr(lower(l.city || ' ' || l.state || ' ' || l.country || ' ' || l.location || ' ' || l.title), lower(?)) > 0")
            params.append(location.strip())
        if category and category.lower() not in ("all", "all homes"):
            conditions.append("lower(l.category) = lower(?)")
            params.append(category)
        if property_type:
            conditions.append("lower(l.property_type) = lower(?)")
            params.append(property_type)
        if guests is not None:
            conditions.append("l.max_guests >= ?")
            params.append(guests)
        if min_price is not None:
            conditions.append("l.price_per_night >= ?")
            params.append(min_price)
        if max_price is not None:
            conditions.append("l.price_per_night <= ?")
            params.append(max_price)
        for amenity in dict.fromkeys(item.strip() for item in (amenities or "").split(",") if item.strip()):
            conditions.append("EXISTS (SELECT 1 FROM json_each(l.amenities) a WHERE lower(a.value) = lower(?))")
            params.append(amenity)
        if check_in and check_out:
            conditions.append("""NOT EXISTS (SELECT 1 FROM bookings b WHERE b.listing_id = l.id
                AND b.status = 'confirmed' AND b.check_in < ? AND b.check_out > ?)""")
            params.extend([check_out.isoformat(), check_in.isoformat()])
        ordering = {
            "recommended": "l.is_guest_favorite DESC, l.id ASC",
            "price_asc": "l.price_per_night ASC, l.id ASC",
            "price_desc": "l.price_per_night DESC, l.id ASC",
            "rating": "l.rating DESC, l.review_count DESC, l.id ASC",
        }[sort]
        where = " AND ".join(conditions)
        # A read snapshot keeps total and items consistent with concurrent writes.
        db.execute("BEGIN")
        try:
            total = db.execute(f"SELECT COUNT(*) FROM listings l WHERE {where}", params).fetchone()[0]
            rows = db.execute(f"SELECT l.* FROM listings l WHERE {where} ORDER BY {ordering} LIMIT ? OFFSET ?", params + [limit, (page - 1) * limit]).fetchall()
        finally:
            db.commit()
        return {"items": [listing_dict(row) for row in rows], "total": total, "page": page, "pages": math.ceil(total / limit)}

    @application.get("/api/listings/{listing_id}", response_model=ListingDetail)
    def listing_detail(listing_id: int, db: DB):
        listing = get_listing(db, listing_id)
        data = listing_dict(listing)
        data["host"] = user_dict(db.execute("SELECT * FROM users WHERE id = ?", (listing["host_id"],)).fetchone())
        data["reviews"] = [dict(row) for row in db.execute(
            """SELECT r.id, u.name AS user_name, u.avatar, r.rating, r.comment, r.created_at
            FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.listing_id = ?
            ORDER BY r.created_at DESC, r.id DESC""", (listing_id,),
        )]
        unavailable = set()
        for booking in db.execute("SELECT check_in, check_out FROM bookings WHERE listing_id = ? AND status = 'confirmed' AND check_out > ?", (listing_id, date.today().isoformat())):
            day = max(date.fromisoformat(booking["check_in"]), date.today())
            end = date.fromisoformat(booking["check_out"])
            while day < end:
                unavailable.add(day.isoformat())
                day += timedelta(days=1)
        data["unavailable_dates"] = sorted(unavailable)
        return data

    @application.post("/api/listings", response_model=Listing, status_code=201)
    def create_listing(payload: ListingCreate, db: DB, user: CurrentUser):
        data = normalized_listing(payload)
        data["host_id"] = user["id"]
        with transaction(db):
            cursor = db.execute(f"INSERT INTO listings ({', '.join(data)}) VALUES ({', '.join('?' for _ in data)})", list(data.values()))
            db.execute("UPDATE users SET is_host = 1 WHERE id = ?", (user["id"],))
            result = listing_dict(get_listing(db, cursor.lastrowid))
        return result

    @application.patch("/api/listings/{listing_id}", response_model=Listing)
    def update_listing(listing_id: int, payload: ListingPatch, db: DB, user: CurrentUser):
        with transaction(db):
            listing = get_listing(db, listing_id)
            if listing["host_id"] != user["id"]:
                raise HTTPException(403, "Only the host can edit this listing")
            changes = payload.model_dump(exclude_unset=True)
            if not changes:
                raise HTTPException(400, "Provide at least one editable field")
            if any(value is None for value in changes.values()):
                raise HTTPException(422, "Listing fields cannot be null")
            original = listing_dict(listing)
            editable = {key: original[key] for key in ListingCreate.model_fields}
            editable.update(changes)
            validated = normalized_listing(ListingCreate.model_validate(editable))
            booked_guests = db.execute("SELECT MAX(guests) FROM bookings WHERE listing_id = ? AND status = 'confirmed' AND check_out > ?", (listing_id, date.today().isoformat())).fetchone()[0]
            if booked_guests and validated["max_guests"] < booked_guests:
                raise HTTPException(409, "Guest capacity cannot be lower than an upcoming reservation")
            db.execute(f"UPDATE listings SET {', '.join(f'{field} = ?' for field in validated)} WHERE id = ?", [*validated.values(), listing_id])
            result = listing_dict(get_listing(db, listing_id))
        return result

    @application.delete("/api/listings/{listing_id}")
    def delete_listing(listing_id: int, db: DB, user: CurrentUser):
        with transaction(db):
            listing = get_listing(db, listing_id)
            if listing["host_id"] != user["id"]:
                raise HTTPException(403, "Only the host can delete this listing")
            if db.execute("SELECT 1 FROM bookings WHERE listing_id = ? AND status = 'confirmed' AND check_out > ? LIMIT 1", (listing_id, date.today().isoformat())).fetchone():
                raise HTTPException(409, "This home has upcoming or current reservations. Cancel them before removing it.")
            db.execute("UPDATE listings SET deleted_at = ? WHERE id = ?", (utc_now(), listing_id))
            db.execute("DELETE FROM wishlist WHERE listing_id = ?", (listing_id,))
        return {"deleted": True}

    @application.get("/api/host/listings", response_model=list[Listing])
    def host_listings(db: DB, user: CurrentUser):
        return [listing_dict(row) for row in db.execute("SELECT * FROM listings WHERE host_id = ? AND deleted_at IS NULL ORDER BY id DESC", (user["id"],))]

    @application.get("/api/host/bookings", response_model=list[Booking])
    def host_bookings(db: DB, user: CurrentUser):
        rows = db.execute("""SELECT b.* FROM bookings b JOIN listings l ON l.id = b.listing_id
            WHERE l.host_id = ? ORDER BY b.check_in DESC, b.id DESC""", (user["id"],)).fetchall()
        return [booking_dict(db, row) for row in rows]

    @application.post("/api/bookings/quote", response_model=Quote)
    def booking_quote(payload: QuoteInput, db: DB, user: CurrentUser):
        listing = get_listing(db, payload.listing_id)
        assert_available(db, listing, payload.check_in, payload.check_out, payload.guests)
        return quote_for(listing, payload.check_in, payload.check_out)

    @application.post("/api/bookings", response_model=Booking, status_code=201)
    def create_booking(payload: BookingInput, db: DB, user: CurrentUser):
        with transaction(db):
            listing = get_listing(db, payload.listing_id)
            if listing["host_id"] == user["id"]:
                raise HTTPException(400, "You cannot book your own home")
            assert_available(db, listing, payload.check_in, payload.check_out, payload.guests)
            quote = quote_for(listing, payload.check_in, payload.check_out)
            cursor = db.execute(
                """INSERT INTO bookings (listing_id, user_id, check_in, check_out, guests, nights,
                subtotal, cleaning_fee, service_fee, total, status, confirmation_code, payment_method, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?)""",
                (payload.listing_id, user["id"], payload.check_in.isoformat(), payload.check_out.isoformat(),
                 payload.guests, quote["nights"], quote["subtotal"], quote["cleaning_fee"], quote["service_fee"],
                 quote["total"], f"HM{uuid.uuid4().hex[:10].upper()}", payload.payment_method or "card", utc_now()),
            )
            result = booking_dict(db, db.execute("SELECT * FROM bookings WHERE id = ?", (cursor.lastrowid,)).fetchone())
        return result

    @application.get("/api/bookings", response_model=list[Booking])
    def guest_bookings(db: DB, user: CurrentUser):
        return [booking_dict(db, row) for row in db.execute("SELECT * FROM bookings WHERE user_id = ? ORDER BY check_in DESC, id DESC", (user["id"],)).fetchall()]

    @application.post("/api/bookings/{booking_id}/cancel", response_model=Booking)
    def cancel_booking(booking_id: int, db: DB, user: CurrentUser):
        with transaction(db):
            booking = db.execute("SELECT * FROM bookings WHERE id = ?", (booking_id,)).fetchone()
            if booking is None:
                raise HTTPException(404, "Booking not found")
            host_id = get_listing(db, booking["listing_id"], include_deleted=True)["host_id"]
            if user["id"] not in (booking["user_id"], host_id):
                raise HTTPException(403, "Only the guest or host can cancel this reservation")
            if booking["status"] == "confirmed":
                if booking["check_in"] <= date.today().isoformat():
                    raise HTTPException(400, "Reservations cannot be cancelled on or after check-in")
                db.execute("UPDATE bookings SET status = 'cancelled' WHERE id = ?", (booking_id,))
            result = booking_dict(db, db.execute("SELECT * FROM bookings WHERE id = ?", (booking_id,)).fetchone())
        return result

    @application.get("/api/wishlist", response_model=list[Listing])
    def wishlist(db: DB, user: CurrentUser):
        return [listing_dict(row) for row in db.execute("""SELECT l.* FROM wishlist w
            JOIN listings l ON l.id = w.listing_id WHERE w.user_id = ? AND l.deleted_at IS NULL
            ORDER BY w.created_at DESC, l.id DESC""", (user["id"],))]

    @application.post("/api/wishlist/{listing_id}")
    def save_listing(listing_id: int, db: DB, user: CurrentUser):
        with transaction(db):
            get_listing(db, listing_id)
            db.execute("INSERT OR IGNORE INTO wishlist (user_id, listing_id) VALUES (?, ?)", (user["id"], listing_id))
        return {"saved": True}

    @application.delete("/api/wishlist/{listing_id}")
    def unsave_listing(listing_id: int, db: DB, user: CurrentUser):
        with transaction(db):
            db.execute("DELETE FROM wishlist WHERE user_id = ? AND listing_id = ?", (user["id"], listing_id))
        return {"saved": False}

    return application


app = create_app()
