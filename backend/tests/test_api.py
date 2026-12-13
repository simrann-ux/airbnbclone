from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from decimal import Decimal
from threading import Barrier

import pytest

from app.database import connect, initialize


LISTING_FIELDS = {
    "id", "host_id", "title", "description", "city", "state", "country", "location",
    "category", "property_type", "price_per_night", "cleaning_fee", "service_fee_percent",
    "max_guests", "bedrooms", "beds", "bathrooms", "amenities", "photos", "rating",
    "review_count", "is_guest_favorite", "is_superhost", "latitude", "longitude",
}
BOOKING_FIELDS = {
    "id", "listing_id", "user_id", "check_in", "check_out", "guests", "nights", "subtotal",
    "cleaning_fee", "service_fee", "total", "status", "confirmation_code", "created_at",
    "listing", "guest_name",
}


def dates(start=90, nights=3):
    arrival = date.today() + timedelta(days=start)
    return {"check_in": arrival.isoformat(), "check_out": (arrival + timedelta(days=nights)).isoformat()}


def request_body(listing_id=2, start=90, nights=3, guests=2):
    return {"listing_id": listing_id, "guests": guests, **dates(start, nights)}


def assert_error(response, status):
    assert response.status_code == status, response.text
    assert set(response.json()) == {"detail"}
    assert isinstance(response.json()["detail"], str)
    assert response.json()["detail"]


def make_listing(client, payload, user_id=2):
    response = client.post("/api/listings", json=payload, headers={"X-User-Id": str(user_id)})
    assert response.status_code == 201, response.text
    return response.json()


def make_booking(client, **kwargs):
    response = client.post("/api/bookings", json=request_body(**kwargs))
    assert response.status_code == 201, response.text
    return response.json()


def test_health_and_openapi(client):
    assert client.get("/api/health").json() == {"status": "ok", "database": "connected"}
    schema = client.get("/openapi.json").json()
    assert "/api/bookings/quote" in schema["paths"]
    assert "/api/host/listings" in schema["paths"]


def test_users_and_mock_auth(client):
    users = client.get("/api/users").json()
    assert len(users) == 4
    assert users[0]["id"] == 1 and users[0]["is_host"] is False
    assert users[1]["id"] == 2 and users[1]["is_host"] is True
    assert client.get("/api/me").json() == users[0]
    assert client.get("/api/me", headers={"X-User-Id": "2"}).json() == users[1]
    assert_error(client.get("/api/me", headers={"X-User-Id": "999"}), 401)
    assert_error(client.get("/api/me", headers={"X-User-Id": "not-an-id"}), 422)


def test_seed_counts_contract_and_unique_covers(client):
    response = client.get("/api/listings", params={"limit": 100}).json()
    assert response["total"] == 36
    assert response["pages"] == 1
    cities = Counter(listing["city"] for listing in response["items"])
    assert cities == {"Goa": 8, "Lonavala": 8, "Mumbai": 6, "Alibaug": 6, "Manali": 3, "Jaipur": 3, "Udaipur": 2}
    covers = set()
    for listing in response["items"]:
        assert set(listing) == LISTING_FIELDS
        assert len(listing["photos"]) == len(set(listing["photos"])) == 5
        assert all(photo.startswith("https://images.unsplash.com/photo-") for photo in listing["photos"])
        covers.add(listing["photos"][0])
        assert listing["price_per_night"] > 0
        assert listing["review_count"] >= 4
        assert isinstance(listing["is_superhost"], bool)
    assert len(covers) == 36


def test_seed_idempotency(client, app):
    initialize(app.state.database_path)
    assert client.get("/api/listings").json()["total"] == 36
    assert len(client.get("/api/users").json()) == 4
    db = connect(app.state.database_path)
    try:
        assert db.execute("SELECT COUNT(*) FROM bookings").fetchone()[0] == 8
        assert db.execute("SELECT COUNT(*) FROM reviews").fetchone()[0] == 198
        assert db.execute("PRAGMA foreign_keys").fetchone()[0] == 1
        assert db.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
        assert db.execute("PRAGMA foreign_key_check").fetchall() == []
    finally:
        db.close()


def test_pagination_and_empty_result(client):
    first = client.get("/api/listings").json()
    second = client.get("/api/listings", params={"page": 2}).json()
    assert first["page"] == 1 and first["pages"] == 3 and len(first["items"]) == 12
    assert not {x["id"] for x in first["items"]} & {x["id"] for x in second["items"]}
    assert client.get("/api/listings", params={"page": 20}).json()["items"] == []
    empty = client.get("/api/listings", params={"location": "Atlantis"}).json()
    assert empty == {"items": [], "total": 0, "page": 1, "pages": 0}


@pytest.mark.parametrize("location,total", [("Goa", 8), ("gOa", 8), ("  Lonavala  ", 8), ("Rajasthan", 5), ("Bandra", 2), ("India", 36)])
def test_location_search(client, location, total):
    assert client.get("/api/listings", params={"location": location}).json()["total"] == total


def test_filters_are_combined_case_insensitively(client):
    filters = {"location": "Goa", "category": "Pools", "property_type": "villa", "min_price": 8000, "max_price": 10000, "guests": 6, "amenities": "pool,WIFI, Kitchen"}
    data = client.get("/api/listings", params=filters).json()
    assert data["total"] == 2
    for listing in data["items"]:
        assert listing["city"] == "Goa" and listing["category"] == "Pools"
        assert listing["max_guests"] >= 6
        assert 8000 <= listing["price_per_night"] <= 10000
        assert {"Pool", "Wifi", "Kitchen"} <= set(listing["amenities"])
    assert client.get("/api/listings", params={"amenities": "Helipad"}).json()["total"] == 0
    assert client.get("/api/listings", params={"category": "All"}).json()["total"] == 36


@pytest.mark.parametrize("sort,field,reverse", [("price_asc", "price_per_night", False), ("price_desc", "price_per_night", True), ("rating", "rating", True)])
def test_sorting(client, sort, field, reverse):
    items = client.get("/api/listings", params={"sort": sort, "limit": 100}).json()["items"]
    values = [item[field] for item in items]
    assert values == sorted(values, reverse=reverse)


@pytest.mark.parametrize("query,status", [
    ({"page": 0}, 422), ({"limit": 0}, 422), ({"limit": 101}, 422),
    ({"guests": 0}, 422), ({"guests": "two"}, 422), ({"sort": "unsafe"}, 422),
    ({"min_price": -1}, 422), ({"min_price": 100, "max_price": 50}, 400),
    ({"min_price": "NaN"}, 422), ({"max_price": "Infinity"}, 422),
    ({"check_in": "not-a-date", "check_out": "2029-01-05"}, 422),
    ({"check_in": "2029-01-01T12:00:00", "check_out": "2029-01-05"}, 422),
    ({"check_in": "2030-01-01"}, 400),
])
def test_search_validation(client, query, status):
    assert_error(client.get("/api/listings", params=query), status)


def test_search_does_not_interpret_sql_or_wildcards(client):
    for location in ("' OR 1=1 --", "%", "_"):
        assert client.get("/api/listings", params={"location": location}).json()["total"] == 0
    assert client.get("/api/listings", params={"amenities": "' OR 1=1 --"}).json()["total"] == 0
    assert client.get("/api/listings").json()["total"] == 36


def test_detail_host_reviews_and_overnight_dates(client):
    listing = client.get("/api/listings/1").json()
    assert set(listing) == LISTING_FIELDS | {"host", "reviews", "unavailable_dates"}
    assert listing["host"]["id"] == listing["host_id"]
    assert listing["review_count"] == len(listing["reviews"])
    assert listing["rating"] == round(sum(review["rating"] for review in listing["reviews"]) / len(listing["reviews"]), 2)
    assert set(listing["reviews"][0]) == {"id", "user_name", "avatar", "rating", "comment", "created_at"}
    booking = next(item for item in client.get("/api/bookings").json() if item["listing_id"] == 1)
    assert listing["unavailable_dates"] == [(date.fromisoformat(booking["check_in"]) + timedelta(days=i)).isoformat() for i in range(booking["nights"])]
    assert booking["check_out"] not in listing["unavailable_dates"]
    assert_error(client.get("/api/listings/99999"), 404)


def test_existing_bookings_are_future_and_owned(client):
    mine = client.get("/api/bookings").json()
    assert len(mine) == 4
    for booking in mine:
        assert set(booking) == BOOKING_FIELDS
        assert booking["user_id"] == 1
        assert date.fromisoformat(booking["check_in"]) > date.today()
        assert booking["guest_name"] == "Aarav Sharma"
        assert set(booking["listing"]) == LISTING_FIELDS
    assert client.get("/api/host/listings").json() == []
    owned = client.get("/api/host/listings", headers={"X-User-Id": "2"}).json()
    assert len(owned) == 24 and all(x["host_id"] == 2 for x in owned)
    host_bookings = client.get("/api/host/bookings", headers={"X-User-Id": "2"}).json()
    assert host_bookings and all(x["listing"]["host_id"] == 2 for x in host_bookings)
    assert client.get("/api/host/bookings").json() == []


def test_guest_can_become_a_host(client, listing_payload):
    listing = make_listing(client, listing_payload, user_id=1)
    assert set(listing) == LISTING_FIELDS
    assert listing["host_id"] == 1
    assert listing["location"] == "Pune, Maharashtra"
    assert listing["rating"] == 0 and listing["review_count"] == 0
    assert listing["is_superhost"] is False
    assert client.get("/api/me").json()["is_host"] is True
    assert client.get("/api/host/listings").json()[0]["id"] == listing["id"]
    assert client.get(f"/api/listings/{listing['id']}").json()["reviews"] == []


@pytest.mark.parametrize("field,value", [
    ("title", " "), ("price_per_night", 0), ("price_per_night", -10),
    ("price_per_night", 0.001), ("max_guests", 0), ("bedrooms", -1),
    ("bathrooms", 0), ("photos", []), ("photos", ["javascript:alert(1)"]),
    ("photos", ["file:///etc/passwd"]), ("latitude", 91), ("longitude", -181),
    ("category", "Unknown"), ("cleaning_fee", -1), ("service_fee_percent", 101),
    ("amenities", [" "]), ("beds", 0), ("host_id", 4), ("is_superhost", True),
])
def test_create_listing_validation(client, listing_payload, field, value):
    listing_payload[field] = value
    assert_error(client.post("/api/listings", json=listing_payload), 422)


def test_patch_listing_ownership_and_validation(client, listing_payload):
    listing = make_listing(client, listing_payload)
    path = f"/api/listings/{listing['id']}"
    assert_error(client.patch(path, json={"title": "A different title"}), 403)
    auth = {"X-User-Id": "2"}
    response = client.patch(path, headers=auth, json={"price_per_night": 5000, "amenities": ["Wifi", "Pool", "Wifi"]})
    assert response.status_code == 200
    assert response.json()["price_per_night"] == 5000
    assert response.json()["amenities"] == ["Wifi", "Pool"]
    assert_error(client.patch(path, headers=auth, json={}), 400)
    assert_error(client.patch(path, headers=auth, json={"max_guests": 0}), 422)
    assert_error(client.patch(path, headers=auth, json={"title": None}), 422)
    assert_error(client.patch(path, headers=auth, json={"rating": 5}), 422)
    assert_error(client.patch("/api/listings/99999", headers=auth, json={"title": "Another title"}), 404)


def test_quote_and_booking_match_with_payment_mocked(client):
    body = request_body()
    quote_response = client.post("/api/bookings/quote", json=body)
    assert quote_response.status_code == 200
    quote = quote_response.json()
    assert quote == {"nights": 3, "nightly_rate": 12400, "subtotal": 37200, "cleaning_fee": 1250, "service_fee": 4464, "total": 42914, "currency": "INR"}
    response = client.post("/api/bookings", json={**body, "payment_method": "upi"})
    assert response.status_code == 201
    booking = response.json()
    assert set(booking) == BOOKING_FIELDS
    assert booking["status"] == "confirmed"
    assert booking["confirmation_code"].startswith("HM")
    for field in ("nights", "subtotal", "cleaning_fee", "service_fee", "total"):
        assert booking[field] == quote[field]
    assert booking["id"] in [item["id"] for item in client.get("/api/bookings").json()]
    assert booking["id"] not in [item["id"] for item in client.get("/api/bookings", headers={"X-User-Id": "4"}).json()]
    assert booking["id"] in [item["id"] for item in client.get("/api/host/bookings", headers={"X-User-Id": "2"}).json()]


def test_money_rounding_and_quote_is_not_a_reservation(client, listing_payload):
    listing_payload.update(price_per_night=1234.565, cleaning_fee=199.995, service_fee_percent=12.5)
    listing = make_listing(client, listing_payload)
    quote_body = request_body(listing_id=listing["id"], nights=3)
    quote = client.post("/api/bookings/quote", json=quote_body).json()
    assert quote["nightly_rate"] == 1234.57
    assert quote["subtotal"] == 3703.71
    assert quote["cleaning_fee"] == 200
    assert quote["service_fee"] == 462.96
    assert Decimal(str(quote["total"])) == Decimal("4366.67")
    assert client.get(f"/api/listings/{listing['id']}").json()["unavailable_dates"] == []
    assert client.post("/api/bookings/quote", json=quote_body).status_code == 200


@pytest.mark.parametrize("updates,status", [
    ({"check_in": "yesterday"}, 422), ({"check_out": "2026-02-30"}, 422),
    ({"check_in": "2030-01-01T00:00:00"}, 422), ({"check_in": 1900000000}, 422),
    ({"guests": 0}, 422), ({"guests": -1}, 422), ({"guests": 2.5}, 422),
    ({"guests": 20}, 400), ({"listing_id": 99999}, 404),
    ({"total": 1}, 422), ({"user_id": 4}, 422),
])
def test_booking_validation(client, updates, status):
    assert_error(client.post("/api/bookings", json={**request_body(), **updates}), status)


@pytest.mark.parametrize("start,nights", [(-2, 3), (10, 0), (10, -1), (10, 366)])
def test_booking_and_search_date_rules(client, start, nights):
    assert_error(client.post("/api/bookings", json=request_body(start=start, nights=nights)), 400)
    assert_error(client.post("/api/bookings/quote", json=request_body(start=start, nights=nights)), 400)
    assert_error(client.get("/api/listings", params=dates(start, nights)), 400)


def test_guest_may_book_today_but_not_own_home(client):
    booking = make_booking(client, start=0, nights=1)
    assert booking["check_in"] == date.today().isoformat()
    assert_error(client.post("/api/bookings", json=request_body(), headers={"X-User-Id": "2"}), 400)
    assert_error(client.post(f"/api/bookings/{booking['id']}/cancel"), 400)


@pytest.mark.parametrize("start,nights", [(100, 4), (99, 2), (103, 2), (99, 6), (101, 1)])
def test_all_overlap_shapes_rejected(client, start, nights):
    make_booking(client, start=100, nights=4)
    assert_error(client.post("/api/bookings", json=request_body(start=start, nights=nights)), 409)
    assert_error(client.post("/api/bookings/quote", json=request_body(start=start, nights=nights)), 409)


def test_adjacent_stays_and_other_homes_are_allowed(client):
    make_booking(client, start=100, nights=4)
    make_booking(client, start=98, nights=2)
    make_booking(client, start=104, nights=2)
    make_booking(client, listing_id=3, start=100, nights=4)


def test_availability_search_tracks_booking_and_cancellation(client):
    booking = make_booking(client, start=100, nights=4)
    query = {**dates(101, 1), "limit": 100}
    assert 2 not in [listing["id"] for listing in client.get("/api/listings", params=query).json()["items"]]
    available = client.get("/api/listings", params={**dates(104, 2), "limit": 100}).json()["items"]
    assert 2 in [listing["id"] for listing in available]
    assert client.post(f"/api/bookings/{booking['id']}/cancel").status_code == 200
    assert 2 in [listing["id"] for listing in client.get("/api/listings", params=query).json()["items"]]
    assert dates(100)["check_in"] not in client.get("/api/listings/2").json()["unavailable_dates"]
    make_booking(client, start=100, nights=4)


def test_cancellation_ownership_host_rights_and_idempotency(client):
    booking = make_booking(client)
    path = f"/api/bookings/{booking['id']}/cancel"
    assert_error(client.post(path, headers={"X-User-Id": "4"}), 403)
    assert client.post(path, headers={"X-User-Id": "2"}).json()["status"] == "cancelled"
    assert client.post(path).json()["status"] == "cancelled"
    assert_error(client.post("/api/bookings/99999/cancel"), 404)


def test_booking_prices_are_snapshotted_on_listing_edit(client, listing_payload):
    listing = make_listing(client, listing_payload)
    booking = make_booking(client, listing_id=listing["id"], guests=5)
    path = f"/api/listings/{listing['id']}"
    assert_error(client.patch(path, headers={"X-User-Id": "2"}, json={"max_guests": 4}), 409)
    assert client.patch(path, headers={"X-User-Id": "2"}, json={"price_per_night": 10000, "cleaning_fee": 1200}).status_code == 200
    stored = next(item for item in client.get("/api/bookings").json() if item["id"] == booking["id"])
    assert stored["total"] == booking["total"]
    assert stored["cleaning_fee"] == booking["cleaning_fee"]
    assert stored["listing"]["price_per_night"] == 10000


def test_soft_delete_and_upcoming_booking_guard(client, app, listing_payload):
    listing = make_listing(client, listing_payload)
    path = f"/api/listings/{listing['id']}"
    assert_error(client.delete(path), 403)
    booking = make_booking(client, listing_id=listing["id"])
    auth = {"X-User-Id": "2"}
    assert_error(client.delete(path, headers=auth), 409)
    client.post(f"/api/wishlist/{listing['id']}")
    client.post(f"/api/bookings/{booking['id']}/cancel")
    assert client.delete(path, headers=auth).json() == {"deleted": True}
    assert_error(client.get(path), 404)
    assert_error(client.post("/api/bookings", json=request_body(listing_id=listing["id"])), 404)
    assert_error(client.post("/api/bookings/quote", json=request_body(listing_id=listing["id"])), 404)
    assert_error(client.patch(path, headers=auth, json={"title": "No resurrection"}), 404)
    assert_error(client.post(f"/api/wishlist/{listing['id']}"), 404)
    assert listing["id"] not in [item["id"] for item in client.get("/api/listings", params={"limit": 100}).json()["items"]]
    assert listing["id"] not in [item["id"] for item in client.get("/api/host/listings", headers=auth).json()]
    assert listing["id"] not in [item["id"] for item in client.get("/api/wishlist").json()]
    historical = next(item for item in client.get("/api/bookings").json() if item["id"] == booking["id"])
    assert historical["listing"]["id"] == listing["id"]
    db = connect(app.state.database_path)
    try:
        assert db.execute("SELECT deleted_at FROM listings WHERE id = ?", (listing["id"],)).fetchone()[0]
    finally:
        db.close()


def test_delete_with_completed_booking_preserves_history(client, app, listing_payload):
    listing = make_listing(client, listing_payload)
    booking = make_booking(client, listing_id=listing["id"])
    db = connect(app.state.database_path)
    try:
        db.execute("UPDATE bookings SET check_in = ?, check_out = ? WHERE id = ?", ((date.today() - timedelta(days=6)).isoformat(), (date.today() - timedelta(days=3)).isoformat(), booking["id"]))
    finally:
        db.close()
    assert client.delete(f"/api/listings/{listing['id']}", headers={"X-User-Id": "2"}).status_code == 200
    assert booking["id"] in [item["id"] for item in client.get("/api/bookings").json()]


def test_wishlist_idempotence_and_user_isolation(client):
    original = client.get("/api/wishlist").json()
    assert len(original) == 3
    assert client.post("/api/wishlist/8").json() == {"saved": True}
    assert client.post("/api/wishlist/8").json() == {"saved": True}
    assert len(client.get("/api/wishlist").json()) == 4
    assert 8 not in [item["id"] for item in client.get("/api/wishlist", headers={"X-User-Id": "4"}).json()]
    assert client.delete("/api/wishlist/8").json() == {"saved": False}
    assert client.delete("/api/wishlist/8").json() == {"saved": False}
    assert len(client.get("/api/wishlist").json()) == 3
    assert_error(client.post("/api/wishlist/99999"), 404)
    assert_error(client.post("/api/wishlist/8", headers={"X-User-Id": "99"}), 401)


def test_parallel_booking_requests_have_exactly_one_winner(client, app):
    count = 10
    barrier = Barrier(count)
    body = request_body(start=200, nights=5)

    def reserve(index):
        barrier.wait()
        return client.post("/api/bookings", json=body, headers={"X-User-Id": "1" if index % 2 else "4"})

    with ThreadPoolExecutor(max_workers=count) as pool:
        responses = list(pool.map(reserve, range(count)))
    assert Counter(response.status_code for response in responses) == {201: 1, 409: count - 1}
    db = connect(app.state.database_path)
    try:
        assert db.execute("SELECT COUNT(*) FROM bookings WHERE listing_id = ? AND check_in = ? AND status = 'confirmed'", (body["listing_id"], body["check_in"])).fetchone()[0] == 1
    finally:
        db.close()


def test_database_trigger_and_foreign_keys_protect_direct_writers(client, app):
    import sqlite3

    booking = make_booking(client)
    db = connect(app.state.database_path)
    try:
        with pytest.raises(sqlite3.IntegrityError, match="booking_overlap"):
            db.execute("""INSERT INTO bookings (listing_id,user_id,check_in,check_out,guests,nights,subtotal,cleaning_fee,service_fee,total,status,confirmation_code,created_at)
                SELECT listing_id,user_id,check_in,check_out,guests,nights,subtotal,cleaning_fee,service_fee,total,status,'DUPLICATE',created_at FROM bookings WHERE id = ?""", (booking["id"],))
        with pytest.raises(sqlite3.IntegrityError, match="FOREIGN KEY"):
            db.execute("INSERT INTO wishlist(user_id,listing_id) VALUES (99999,1)")
    finally:
        db.close()


def test_cancelled_booking_cannot_be_reactivated_over_new_reservation(client, app):
    import sqlite3

    booking = make_booking(client)
    client.post(f"/api/bookings/{booking['id']}/cancel")
    make_booking(client)
    db = connect(app.state.database_path)
    try:
        with pytest.raises(sqlite3.IntegrityError, match="booking_overlap"):
            db.execute("UPDATE bookings SET status = 'confirmed' WHERE id = ?", (booking["id"],))
    finally:
        db.close()


def test_cors_for_frontend_and_string_error_for_malformed_body(client):
    response = client.options("/api/bookings", headers={
        "Origin": "http://localhost:3000", "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,x-user-id",
    })
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert_error(client.post("/api/bookings", content="{broken", headers={"Content-Type": "application/json"}), 422)
