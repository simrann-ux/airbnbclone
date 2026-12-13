import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture
def app(tmp_path):
    return create_app(tmp_path / "test.sqlite3")


@pytest.fixture
def client(app):
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def listing_payload():
    return {
        "title": "The Garden House · a quiet city escape",
        "description": "A light-filled private home with a green courtyard and a fully equipped kitchen.",
        "city": "Pune", "state": "Maharashtra", "country": "India",
        "category": "Design", "property_type": "Villa", "price_per_night": 4500,
        "cleaning_fee": 800, "service_fee_percent": 12,
        "max_guests": 6, "bedrooms": 3, "beds": 3, "bathrooms": 2,
        "amenities": ["Wifi", "Kitchen", "Free parking"],
        "photos": ["https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1200"],
        "latitude": 18.52, "longitude": 73.85,
    }
