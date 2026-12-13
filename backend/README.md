# Airbnb clone — educational API

A functional FastAPI + SQLite backend for the accompanying frontend. Uses Python's `sqlite3`, Pydantic contracts, seeded Indian stays and development-only user switching. No external services, credentials or payment account are required.

## Run

Python 3.10+ is supported; development and tests were run with Python 3.12.

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

From the project root, with the included local environment already installed:

```bash
backend/.venv/bin/python -m uvicorn app.main:app --app-dir backend --port 8000
```

- API: `http://localhost:8000/api`
- Interactive documentation: `http://localhost:8000/docs`
- OpenAPI schema: `http://localhost:8000/openapi.json`
- Health check: `GET /api/health`

The database is initialized and seeded automatically on the first startup. The default file is `backend/data/airbnb.sqlite3`, independent of the working directory. Existing data is preserved on subsequent startups.

Environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_PATH` | `backend/data/airbnb.sqlite3` | SQLite file path; use an absolute path when launching from different directories |
| `CORS_ORIGINS` | localhost and 127.0.0.1 on ports 3000 and 3001 | Comma-separated allowed frontend origins |

To start a separate fresh demo without deleting existing data, set `DATABASE_PATH` to a new file. Seed reservations are relative to the date the database is first initialized; restarting does not move or duplicate existing reservations.

## Development authentication

Pass `X-User-Id` on API requests. Omitted headers default to user **1**.

| ID | Name | Initial role |
| --- | --- | --- |
| 1 | Aarav Sharma | Guest |
| 2 | Meera Kapoor | Host |
| 3 | Rohan Desai | Host |
| 4 | Ananya Rao | Guest |

Any user can create a listing. Doing so updates their `is_host` flag. Listing ownership is determined by the authenticated user, never a submitted `host_id`. Host screens only expose that user's properties and reservations. The reservation guest and the listing's host may cancel an upcoming reservation; other users may not.

**This is not production authentication.** User headers can be selected by anyone. Keep the app on localhost; replace this mechanism with real authentication and authorization before deployment. Payment is mocked: `payment_method` is only a descriptive string and nothing is charged. Never submit card numbers, secrets or financial credentials.

## Routes

All response contracts use the frontend's requested field names. Monetary values are INR numbers; dates use `YYYY-MM-DD`. Errors use `{ "detail": "a readable explanation" }`, including validation errors.

| Method | Route | Response |
| --- | --- | --- |
| GET | `/api/health` | `{status:"ok", database:"connected"}` |
| GET | `/api/users` | `User[]` |
| GET | `/api/me` | Current `User` |
| GET | `/api/listings` | `{items: Listing[], total, page, pages}` |
| GET | `/api/listings/{id}` | `Listing` plus `host`, `reviews`, `unavailable_dates` |
| POST | `/api/listings` | Created `Listing`, HTTP 201 |
| PATCH | `/api/listings/{id}` | Updated `Listing` |
| DELETE | `/api/listings/{id}` | `{deleted:true}` |
| GET | `/api/host/listings` | Current host's `Listing[]` |
| GET | `/api/host/bookings` | Reservations for current host's homes, `Booking[]` |
| POST | `/api/bookings/quote` | `{nights, nightly_rate, subtotal, cleaning_fee, service_fee, total, currency:"INR"}` |
| POST | `/api/bookings` | Created `Booking`, HTTP 201 |
| GET | `/api/bookings` | Current guest's `Booking[]` |
| POST | `/api/bookings/{id}/cancel` | Updated `Booking` |
| GET | `/api/wishlist` | Current user's saved `Listing[]` |
| POST | `/api/wishlist/{listing_id}` | `{saved:true}` |
| DELETE | `/api/wishlist/{listing_id}` | `{saved:false}` |

### Search

`GET /api/listings` accepts:

- `location`: case-insensitive literal substring across city, state, country, neighborhood and title.
- `check_in`, `check_out`: must be supplied together. Filters out overlapping confirmed reservations.
- `guests`: positive integer, filtered against maximum capacity.
- `category`: Beachfront, Cabins, Amazing views, Countryside, Design, Luxe or Pools. `All` / `All homes` disable this filter.
- `min_price`, `max_price`: inclusive nightly price bounds.
- `property_type`: case-insensitive exact match, e.g. Villa, Apartment, Cabin, Cottage, Studio, Farm stay or Haveli.
- `amenities`: comma-separated, case-insensitive exact names; **all** requested amenities must be present. Example: `Wifi,Pool,Kitchen`.
- `page`: defaults to 1; `limit`: defaults to 12, maximum 100.
- `sort`: `recommended` (default), `price_asc`, `price_desc`, `rating`.

Filters combine with AND. Empty searches return `items: []`, `total: 0`, `pages: 0`. Pages beyond the end return an empty item list. Sorts have stable ID tie-breakers.

### Create or update a listing

Required create fields: `title`, `city`, `price_per_night`, `photos` (at least one HTTP/HTTPS URL).

Editable fields: `title`, `description`, `city`, `state`, `country`, `location`, `category`, `property_type`, `price_per_night`, `cleaning_fee`, `service_fee_percent`, `max_guests`, `bedrooms`, `beds`, `bathrooms`, `amenities`, `photos`, `latitude`, `longitude`. OpenAPI documents all defaults and bounds. Missing location is derived from city and state.

Server-owned fields such as `host_id`, rating, review count and badges cannot be supplied. PATCH accepts any nonempty subset of editable fields and validates the merged result; null values are rejected. Capacity cannot be reduced below an existing current/future confirmed reservation.

Deletion is soft: the home disappears from search, host inventory and wishlists, while historical reservations retain their listing. Homes with any confirmed booking whose check-out is after today cannot be deleted, including already-started stays. Cancel future reservations first.

### Quotes and reservations

```json
{
  "listing_id": 2,
  "check_in": "2027-06-10",
  "check_out": "2027-06-13",
  "guests": 2
}
```

Use dates on/after today and no more than 365 nights per stay. For `POST /api/bookings`, optionally include `"payment_method": "card"` or `"upi"`. A quote validates availability but does not hold dates. The reservation endpoint recalculates prices and rechecks availability atomically. Hosts cannot reserve their own properties.

- Nights = check-out minus check-in.
- Subtotal = nightly rate × nights.
- Service fee = subtotal × `service_fee_percent` / 100.
- Total = subtotal + cleaning fee + service fee.
- Amounts are rounded to two decimal places using decimal half-up rounding.
- Prices are snapshotted on the booking; later listing edits do not alter the booked total.
- Status is `confirmed` or `cancelled`. Cancellation is idempotent, but an active booking cannot be cancelled on/after its check-in date.
- Overlap is half-open: `[check_in, check_out)`. A check-out day is not an unavailable overnight date, so adjacent bookings are valid.
- Cancelled bookings never block dates. Listing detail exposes each current/future blocked overnight date individually.

Expected error status codes: 400 for business/date validation, 401 for unknown demo users, 403 for ownership violations, 404 for missing/deleted resources, 409 for unavailable dates or conflicting state, 422 for invalid request fields. Database contention that exhausts the busy timeout returns 503 with `Retry-After`.

## Seed data

- **36 listings:** 8 Goa, 8 Lonavala, 6 Mumbai, 6 Alibaug, 3 Manali, 3 Jaipur, 2 Udaipur.
- **4 users**, **198 reviews**, **8 future confirmed bookings**, **5 wishlist entries** (3 for user 1).
- All seven requested categories, with varied home types, prices, capacity, amenities and neighborhood descriptions.
- **Five different fixed Unsplash photos per listing**, **36 distinct hero photos** from 42 source photos. All final source URLs were checked and returned HTTP 200 images. These are illustrative photographs, not claims about real Indian properties; some gallery photos are shared across listings.
- Seed values are inserted together in one transaction and are not overwritten on restart.

## SQLite integrity and concurrency

Each request gets a separate connection with foreign keys enabled and a 20-second busy timeout. WAL allows readers alongside a writer. All mutations use **`BEGIN IMMEDIATE`**, taking SQLite's writer reservation **before** availability/ownership checks. Checking overlap and inserting a reservation therefore happen inside one serialized transaction. Two concurrent requests cannot both reserve the same nights.

A partial availability index supports the half-open overlap query. Insert and update triggers also reject confirmed booking overlaps for direct SQL writers. Other indexes cover guest booking history, listing ownership, reviews and common listing filters. Listing edits, deletion, wishlist writes and cancellation use the same transaction discipline, avoiding booking/deletion races.

## Tests

```bash
cd backend
.venv/bin/python -m pytest
```

Or from the root:

```bash
backend/.venv/bin/python -m pytest backend/tests -c backend/pytest.ini
```

Each test has an isolated temporary SQLite database. The suite covers response contracts, seed idempotency, pagination, search combinations, sorting, strict date input, malformed bodies, monetary rounding, authorization, guest-to-host transitions, booking pricing snapshots, all overlap shapes, adjacent stays, cancellation, availability, soft deletion, wishlist isolation, foreign keys and database triggers. A parallel stress test submits **10 competing booking requests** and requires **exactly one success and nine conflicts**.
