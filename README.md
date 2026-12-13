# Airbnb India — full-stack marketplace clone

An original, educational implementation of an Airbnb-style accommodation marketplace. Built with **React, Next.js, TypeScript, FastAPI and SQLite**. Payments and authentication are intentionally mocked; listing data, reservations, availability and wishlists are real and persisted.

## Quick start

**Prerequisites:** Node.js 20.9+ (22 recommended), npm, and Python 3.10+ (3.12 recommended).

### 1. Install dependencies

Run from the project root:

```bash
npm install
python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
```

Windows: use `backend\.venv\Scripts\python.exe` instead of `backend/.venv/bin/python`.

### 2. Start the backend — terminal 1

```bash
backend/.venv/bin/python -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

### 3. Start the frontend — terminal 2

```bash
npm run dev
```

Open **http://localhost:3000**. API documentation: **http://localhost:8000/docs**.

The first backend startup automatically creates and seeds `backend/data/airbnb.sqlite3`. Restarting either server preserves changes. No API keys, payment accounts, migrations or manual seed commands are needed.

### Production frontend

```bash
npm run build
npm start
```

Keep FastAPI running separately. Next.js proxies `/api/*` to FastAPI through a rewrite; the browser uses same-origin requests. To change the backend address, copy `.env.example` to `.env.local` and set `API_URL`, then restart Next.js.

## What is implemented

- **Explore:** photo-forward destination carousels, guest-favourite badges, INR prices and ratings, photo navigation and persistent wishlist hearts.
- **Search:** location, date range and guest count; unavailable listings are excluded on the server.
- **Filters:** category, min/max nightly price, property type, amenities, price/rating sorting and numbered pagination.
- **Listing details:** five-image gallery and fullscreen viewer, descriptions, host details, amenities, sleeping arrangements, reviews and illustrative location map.
- **Availability:** responsive month calendar with blocked nights, adjacent-stay checkout support, guest capacity limits and itemised pricing.
- **Booking:** validated quote, mocked card/UPI checkout, persisted confirmation code, My Trips and cancellation that releases reserved dates.
- **Hosting:** owned listing cards, create/edit/delete forms, URL photo previews, amenity selection, reservation list and guest details.
- **Profiles:** switch between seeded guest/host users from the account menu. All users may become hosts by creating a listing.
- **UI:** responsive layouts, mobile navigation, sticky booking panel, accessible labelled controls, focus-managed modals, loading/error/empty states and notifications.

### Demo profiles

Use the top-right menu → **Switch demo profile**.

| Profile | ID | Starting role |
| --- | --- | --- |
| Aarav Sharma | 1 | Traveller |
| Meera Kapoor | 2 | Host |
| Rohan Desai | 3 | Host |
| Ananya Rao | 4 | Traveller |

The selected profile is saved in browser local storage and sent as `X-User-Id`. Requests without a header default to user 1. **This is not secure authentication and must not be exposed as a production service.** Ownership checks are enforced within this demo identity model.

## Suggested evaluation walkthrough

1. Browse the destination rows, move through card photos and save a home using its heart.
2. Search Goa, pick dates and guests, apply a price or amenity filter, then open a listing.
3. Select available dates, click **Reserve**, accept the demo terms and **Confirm and pay**.
4. Open **Trips**, reload, and see the persisted booking. The same nights are blocked on that listing.
5. Cancel the reservation and verify the dates become available again.
6. Switch to Meera or Rohan to inspect their listings and guest reservations.
7. Open **Become a host**, create a listing with a photo URL, edit its price, then delete it.
8. Try booking an already occupied date range or deleting a home with a future reservation—the backend rejects the operation.

## Architecture

```text
Browser
  └─ React / Next.js App Router (TypeScript, responsive CSS)
       ├─ shared profile + wishlist + toast context
       ├─ local search/form/calendar state
       └─ /api/* same-origin requests
            └─ Next.js rewrite → FastAPI
                 ├─ Pydantic validation
                 ├─ demo identity and ownership checks
                 ├─ availability and pricing logic
                 └─ SQLite (WAL, foreign keys, indexed queries,
                            atomic writes, overlap-prevention triggers)
```

### Project layout

```text
src/app/
  page.tsx                  Explore, search and results
  rooms/[id]/               Listing detail and availability
  book/[id]/                Checkout and confirmation
  trips/                    Persisted guest reservations
  wishlists/                Saved homes
  hosting/                  Host listing CRUD and reservations
src/components/             Navigation, calendar, cards, modals and context
src/lib/                    API helper, date/currency utilities, shared types
backend/app/
  main.py                   HTTP routes and business rules
  database.py               Schema, connections and transactions
  schemas.py                Pydantic request/response validation
  seed.py                   Original demo data
backend/tests/test_api.py    Isolated API and concurrency tests
tests/marketplace.spec.ts    Browser end-to-end tests
```

### Database schema

| Table | Important columns | Relationships / purpose |
| --- | --- | --- |
| `users` | `id`, `name`, `avatar`, `is_host`, `joined_year`, `about` | A user can book stays and own listings. |
| `listings` | `id`, `host_id`, `title`, `description`, location fields, category/type, rates/fees, capacity/rooms, `photos`, `amenities`, ratings/badges, coordinates, `deleted_at` | `host_id → users.id`. Photo URLs and amenities are JSON arrays. Soft deletion preserves reservation history. |
| `bookings` | `id`, `listing_id`, `user_id`, `check_in`, `check_out`, guests/nights, price snapshot, `status`, `confirmation_code`, `payment_method`, `created_at` | References a listing and guest. Unique confirmation code. Check constraints enforce positive capacity, valid date ordering and allowed statuses. |
| `reviews` | `id`, `listing_id`, `user_id`, `rating`, `comment`, `created_at` | Listing/user foreign keys; rating constrained to 1–5. |
| `wishlist` | `user_id`, `listing_id`, `created_at` | Composite primary key prevents duplicate favourites. |

Relations: `users 1:N listings`, `users 1:N bookings`, `listings 1:N bookings`, `listings 1:N reviews`, and `users N:M listings` through wishlist.

Indexes cover listing ownership/location, guest trips, listing reviews and confirmed booking availability. Foreign keys are enabled on every connection. Photos and amenity lists are JSON values inside SQLite rather than separate join tables to keep this small demo straightforward; filtering uses SQLite JSON functions. Money is stored as numeric values and calculated using Python Decimal with two-decimal, half-up rounding; each booking stores its accepted price snapshot.

### Booking integrity

A confirmed booking occupies **[check-in, checkout)**. Therefore checkout on another guest’s check-in date is valid. Cancelled bookings do not block availability.

Booking creation starts `BEGIN IMMEDIATE` **before** checking availability and inserting. SQLite serialises competing writers, preventing two successful reservations of the same dates. Insert/update triggers also enforce non-overlap for direct database writes. The backend revalidates dates, guest capacity and pricing at confirmation—quotes do not hold inventory. The tests include ten simultaneous attempts for the same stay, requiring one success and nine conflicts.

Hosts cannot book their own homes. Future/current confirmed bookings prevent deletion and capacity reductions below the reserved guest count. Cancellation is allowed before the check-in date; listing data and prior booking totals persist independently.

## Seed data

- **36 listings** across Goa (8), Lonavala (8), Mumbai (6), Alibaug (6), Manali (3), Jaipur (3) and Udaipur (2).
- **4 profiles, 198 reviews, 8 existing future reservations and 5 saved wishlist entries.**
- Five photo URLs per listing and distinct cover images. Images are illustrative Unsplash photographs, not actual representations of these fictional properties.
- Existing reservation dates are calculated relative to the day the database is first created, not hardcoded to an expired date.

To get a fresh seed without deleting existing work, point FastAPI at a new database file:

```bash
DATABASE_PATH="$PWD/backend/data/fresh-demo.sqlite3" backend/.venv/bin/python -m uvicorn app.main:app --app-dir backend --port 8000
```

Stop the existing backend first when reusing port 8000.

## Testing

### Backend

```bash
backend/.venv/bin/python -m pytest backend/tests -c backend/pytest.ini
```

The suite uses temporary isolated databases and covers seed consistency, filters/pagination, ownership, malformed inputs, monetary rounding, overlapping/adjacent bookings, cancellation, concurrent writes, soft deletion and wishlists.

### Frontend

```bash
npm run typecheck
npm run build
```

### Browser end-to-end

Start both servers, then run:

```bash
npm run test:e2e
```

Tests use installed Google Chrome by default. Alternatively:

```bash
npx playwright install chromium
PLAYWRIGHT_CHROMIUM_CHANNEL=chromium npm run test:e2e
```

These tests drive the real UI through search/filters/pagination, saved homes, gallery/calendar, checkout, persisted trips, cancellation, host CRUD/profile switching and mobile layouts. They create then cancel a demo booking and create then delete a test listing; these historical test records remain in the local database. Use a separate `DATABASE_PATH` for completely isolated browser runs. Screenshots are written to `screenshots/`, reports to `playwright-report/`.

## Assumptions and intentional placeholders

- Airbnb India is the visual reference; the original site changes by location, season and account. This is a close educational recreation, not a claim of pixel-identical reproduction of every Airbnb screen.
- Homes and core booking/hosting workflows work. Experiences, Services, host messaging, identity verification and informational footer links show placeholder notifications.
- Payment confirmation is mocked. **Do not enter real card, bank or identity information.**
- Maps are labelled, illustrative CSS maps. Search-results price pins link to homes but do not represent geographic positions.
- Photos are accepted via HTTP(S) URLs. File/cloud uploads and post-stay review submission are not implemented.
- Seed reviews, ratings and Superhost/guest-favourite badges are demo content. No proprietary Airbnb source, listing records or user information is used.
- Prices are INR, display rounded rupees, and include nightly charges, cleaning and a percentage service fee in checkout. No additional tax calculation is included.
- Simplified cancellation: full demo refund before check-in; no cancellation on or after the check-in day.
- All 42 seed property photos are cached in `public/stay-images/` for fast, reliable local display. User-added external photo URLs, profile avatars and the optional Google Font need internet access. System fonts are the fallback; no external API keys are needed.
- Light mode only. SQLite and mock identity are appropriate for local assignment evaluation, not a public production deployment.

For endpoint details, request examples and backend configuration, see [backend/README.md](backend/README.md).

## Troubleshooting

- **Homes don’t load:** check `http://localhost:8000/api/health`; ensure FastAPI is running and `API_URL` matches its port.
- **Port 3000 is occupied:** Next.js may choose 3001; use the URL printed in its terminal. Set `E2E_BASE_URL=http://127.0.0.1:3001` for browser tests.
- **Unavailable dates:** select different nights or cancel the owning profile’s reservation in Trips.
- **Cannot delete a seeded home:** it may have an active booking; this is intentional data-integrity protection. Use a newly created listing to demonstrate deletion.
- **Profile has no listings:** switch to a seeded host or create a home using the current profile.

---

Educational assignment only. Not affiliated with or endorsed by Airbnb.
