"""SQLite connections and short, serialized write transactions."""

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path

DEFAULT_DATABASE = Path(__file__).resolve().parent.parent / "data" / "airbnb.sqlite3"

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    avatar TEXT NOT NULL,
    is_host INTEGER NOT NULL DEFAULT 0 CHECK(is_host IN (0,1)),
    joined_year INTEGER NOT NULL,
    about TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS listings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    host_id INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT 'India',
    location TEXT NOT NULL,
    category TEXT NOT NULL,
    property_type TEXT NOT NULL,
    price_per_night REAL NOT NULL CHECK(price_per_night > 0),
    cleaning_fee REAL NOT NULL DEFAULT 0 CHECK(cleaning_fee >= 0),
    service_fee_percent REAL NOT NULL DEFAULT 12 CHECK(service_fee_percent BETWEEN 0 AND 100),
    max_guests INTEGER NOT NULL CHECK(max_guests > 0),
    bedrooms INTEGER NOT NULL CHECK(bedrooms >= 0),
    beds INTEGER NOT NULL CHECK(beds > 0),
    bathrooms REAL NOT NULL CHECK(bathrooms > 0),
    amenities TEXT NOT NULL DEFAULT '[]',
    photos TEXT NOT NULL DEFAULT '[]',
    rating REAL NOT NULL DEFAULT 0,
    review_count INTEGER NOT NULL DEFAULT 0,
    is_guest_favorite INTEGER NOT NULL DEFAULT 0,
    is_superhost INTEGER NOT NULL DEFAULT 0,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    deleted_at TEXT
);
CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    listing_id INTEGER NOT NULL REFERENCES listings(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    listing_id INTEGER NOT NULL REFERENCES listings(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    check_in TEXT NOT NULL,
    check_out TEXT NOT NULL CHECK(check_out > check_in),
    guests INTEGER NOT NULL CHECK(guests > 0),
    nights INTEGER NOT NULL CHECK(nights > 0),
    subtotal REAL NOT NULL CHECK(subtotal >= 0),
    cleaning_fee REAL NOT NULL CHECK(cleaning_fee >= 0),
    service_fee REAL NOT NULL CHECK(service_fee >= 0),
    total REAL NOT NULL CHECK(total >= 0),
    status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed', 'cancelled')),
    confirmation_code TEXT NOT NULL UNIQUE,
    payment_method TEXT NOT NULL DEFAULT 'card',
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS wishlist (
    user_id INTEGER NOT NULL REFERENCES users(id),
    listing_id INTEGER NOT NULL REFERENCES listings(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(user_id, listing_id)
);
CREATE INDEX IF NOT EXISTS idx_listings_host ON listings(host_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_listings_location ON listings(city, category, price_per_night) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_bookings_availability ON bookings(listing_id, check_in, check_out) WHERE status = 'confirmed';
CREATE INDEX IF NOT EXISTS idx_bookings_guest ON bookings(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_reviews_listing ON reviews(listing_id, created_at);
-- Defense in depth: maintain overlap prevention even for direct SQL writers.
CREATE TRIGGER IF NOT EXISTS prevent_booking_overlap_insert
BEFORE INSERT ON bookings WHEN NEW.status = 'confirmed'
BEGIN
    SELECT RAISE(ABORT, 'booking_overlap') WHERE EXISTS (
        SELECT 1 FROM bookings WHERE listing_id = NEW.listing_id AND status = 'confirmed'
        AND check_in < NEW.check_out AND check_out > NEW.check_in
    );
END;
CREATE TRIGGER IF NOT EXISTS prevent_booking_overlap_update
BEFORE UPDATE OF listing_id, check_in, check_out, status ON bookings WHEN NEW.status = 'confirmed'
BEGIN
    SELECT RAISE(ABORT, 'booking_overlap') WHERE EXISTS (
        SELECT 1 FROM bookings WHERE listing_id = NEW.listing_id AND status = 'confirmed'
        AND id != NEW.id AND check_in < NEW.check_out AND check_out > NEW.check_in
    );
END;
"""


def connect(path: str | Path) -> sqlite3.Connection:
    connection = sqlite3.connect(str(path), timeout=20, isolation_level=None, check_same_thread=False)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA busy_timeout = 20000")
    return connection


@contextmanager
def transaction(connection: sqlite3.Connection):
    """Reserve the writer before reading availability, not just before insertion."""
    connection.execute("BEGIN IMMEDIATE")
    try:
        yield connection
        connection.commit()
    except BaseException:
        connection.rollback()
        raise


def initialize(path: str | Path | None = None, *, seed: bool = True) -> str:
    database_path = str(path or os.getenv("DATABASE_PATH", DEFAULT_DATABASE))
    if database_path == ":memory:":
        raise ValueError("Use a file-backed SQLite database; requests use separate connections.")
    Path(database_path).parent.mkdir(parents=True, exist_ok=True)
    connection = connect(database_path)
    try:
        connection.execute("PRAGMA journal_mode = WAL")
        connection.executescript(SCHEMA)
        if seed:
            from .seed import seed_database
            with transaction(connection):
                if connection.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
                    seed_database(connection)
    finally:
        connection.close()
    return database_path
