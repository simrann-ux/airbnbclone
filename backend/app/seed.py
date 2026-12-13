"""Deterministic demo homes, real photo URLs, and bookings relative to first run."""

import json
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP

# Fixed Unsplash IDs (no random image service); every home gets a distinct cover
# and five distinct photos. These are representative photos, not actual rentals.
PHOTO_IDS = [
    "1613490493576-7fde63acd811", "1600596542815-ffad4c1539a9",
    "1600607687920-4e2a09cf159d", "1600566753086-00f18fb6b3ea",
    "1600047509807-ba8f99d2cdde", "1600607687939-ce8a6c25118c",
    "1613977257363-707ba9348227", "1600210492486-724fe5c67fb0",
    "1510798831971-661eb04b3739", "1449158743715-0a90ebb6d2d8",
    "1449844908441-8829872d2607", "1600585152915-d208bec867a1",
    "1600573472591-ee6b68d14c68", "1560448204-e02f11c3d0e2",
    "1464146072230-91cabc968266", "1470770841072-f978cf4d019e",
    "1600607688969-a5bfcd646154", "1600210491892-03d54c0aaf87",
    "1600566753190-17f0baa2a6c3", "1600210491369-e753d80a41f3",
    "1600607687644-c7171b42498f", "1600566752355-35792bedcfea",
    "1600607687920-4e2a09cf159d", "1613977257592-4871e5fcd7c4",
    "1600047509782-20d39509f26d", "1600047509358-9dc75507daeb",
    "1600566753051-f0b89df2dd90", "1522708323590-d24dbb6b0267",
    "1449158743715-0a90ebb6d2d8", "1518780664697-55e3ad937233",
    "1510798831971-661eb04b3739", "1564013799919-ab600027ffc6",
    "1568605114967-8130f3a36994", "1570129477492-45c003edd2be",
    "1616486338812-3dadae4b4ace", "1600607688960-e095ff83135c",
    "1600585154340-be6161a56a0c", "1502672260266-1c1ef2d93688",
    "1560184897-ae75f418493e", "1600566752229-250ed79470f8",
    "1615874959474-d609969a20ed", "1618221195710-dd6b41faaea6",
    "1616486029423-aaa4789e8c9a", "1616046229478-9901c5536a45",
    "1600607688969-a5bfcd646154", "1600585154526-990dced4db0d",
]

# city, title, category, type, rate, bedrooms, precise neighborhood, one local detail
HOMES = [
    ("Goa", "The Palm House · a slow-living escape", "Pools", "Villa", 8500, 3, "Assagao", "Spend unhurried mornings beside your private pool, with Assagao's bakeries and independent cafés just a short walk away."),
    ("Goa", "Salt & Sea · an intimate beachfront villa", "Beachfront", "Villa", 12400, 3, "Morjim", "Follow a sandy lane to Morjim beach, then return for golden-hour drinks on the shaded veranda."),
    ("Goa", "Casa Susegad · restored Portuguese home", "Design", "Villa", 6800, 2, "Siolim", "Original patterned floors, antique doors and a leafy courtyard bring Goa's gentle ritmo to this restored village home."),
    ("Goa", "Coconut Grove · your own tropical hideaway", "Countryside", "Cottage", 4900, 2, "Saligao", "Watch palms sway from the hammock and cycle past quiet paddy fields on your way to the village bakery."),
    ("Goa", "The Blue Horizon · sunsets over the Arabian Sea", "Amazing views", "Apartment", 7200, 2, "Dona Paula", "Floor-to-ceiling windows frame the Arabian Sea, and an open terrace is made for lingering over sunset."),
    ("Goa", "Mango Courtyard · a private pool sanctuary", "Pools", "Villa", 9600, 3, "Anjuna", "A sun-dappled pool and outdoor dining table make this garden villa a lovely base for a long weekend with friends."),
    ("Goa", "Villa Aurelia · effortless coastal luxury", "Luxe", "Villa", 18900, 4, "Candolim", "Linen-covered beds, warm stone finishes and a sparkling pool create an easy, beautifully considered coastal stay."),
    ("Goa", "Barefoot at Ashwem · steps from the shore", "Beachfront", "Cottage", 5900, 1, "Ashwem", "Wake to the sound of the waves in a breezy little cottage, with fresh seafood and Ashwem's wide beach on your doorstep."),
    ("Lonavala", "The Glasshouse · a hilltop pool retreat", "Amazing views", "Villa", 11800, 3, "Pawna", "A wraparound deck overlooks the Sahyadri hills, with a private pool and generous spaces for a weekend together."),
    ("Lonavala", "Fern & Fog · a cabin in the hills", "Cabins", "Cabin", 5400, 1, "Khandala", "Settle into a timber cabin with a book, a cup of chai and a front-row seat to the changing mountain light."),
    ("Lonavala", "The Weekend House · poolside living", "Pools", "Villa", 8900, 3, "Tungarli", "Cool off in the pool, gather for a board game and enjoy quiet evenings around the garden dining table."),
    ("Lonavala", "Wildflower Cottage · tucked into the green", "Countryside", "Cottage", 6200, 2, "Malavli", "A flower-filled garden and covered veranda look out toward the hills, close to walking trails and ancient caves."),
    ("Lonavala", "Lake & Light · a Pawna lake hideout", "Amazing views", "Villa", 13200, 4, "Pawna Lake", "Bring the whole family for wide-open lake views, long outdoor lunches and stargazing from the lawn."),
    ("Lonavala", "The Cedar A-frame · a little closer to nature", "Cabins", "Cabin", 7400, 2, "Aamby Valley Road", "Warm timber, a cosy sleeping loft and a forest-facing deck invite you to slow down and switch off."),
    ("Lonavala", "Villa Monsoon · big skies, private pool", "Luxe", "Villa", 16500, 4, "Della Road", "Designed for celebrating together, this generous home pairs spacious suites with an infinity-edge pool and hillside views."),
    ("Lonavala", "Sage House · a design-led mountain escape", "Design", "Villa", 9800, 3, "Khandala", "Earthy textures, sculptural furniture and a bright open-plan living room make this a refreshing retreat from the city."),
    ("Mumbai", "The Bandra Edit · sunlit designer apartment", "Design", "Apartment", 6800, 2, "Bandra West", "Stay among Bandra's favourite cafés and boutiques in a light-filled apartment with thoughtful Indian design details."),
    ("Mumbai", "Sea Glass · a Marine Drive panorama", "Amazing views", "Apartment", 11500, 2, "Marine Drive", "Watch the Queen's Necklace come alive from your window and start each morning with a walk along the promenade."),
    ("Mumbai", "Art House · a creative corner of Colaba", "Design", "Apartment", 5200, 1, "Colaba", "Local prints, well-loved books and a sunny breakfast nook put you in the heart of Mumbai's historic arts district."),
    ("Mumbai", "The Juhu Hideaway · a breath of sea air", "Beachfront", "Apartment", 9400, 2, "Juhu", "A quiet, airy apartment near the beach gives you space to unwind between seaside walks and neighbourhood meals."),
    ("Mumbai", "Skyline Suite · above the city lights", "Luxe", "Apartment", 14800, 3, "Worli", "Enjoy expansive city-and-sea views, plush bedrooms and a beautifully equipped kitchen high above Mumbai's bustle."),
    ("Mumbai", "Little Leaf · a peaceful Bandra studio", "Design", "Studio", 3800, 1, "Pali Hill", "A cleverly designed studio with leafy windows, a proper work desk and excellent coffee just around the corner."),
    ("Alibaug", "Villa Sol · a sun-soaked coastal escape", "Pools", "Villa", 12900, 3, "Awas", "Arrive by ferry, settle into the poolside loungers and let the sea breeze set the pace for your stay."),
    ("Alibaug", "The Beach House · barefoot in Kihim", "Beachfront", "Villa", 9800, 3, "Kihim", "An easy walk from Kihim's soft sand, this breezy coastal home has a generous veranda for lazy afternoon lunches."),
    ("Alibaug", "Ochre House · architecture among the palms", "Design", "Villa", 15400, 4, "Sasawane", "A striking earthy palette, cool stone floors and courtyard spaces connect a contemporary home to its lush surroundings."),
    ("Alibaug", "The Orchard · a quiet Konkan farmhouse", "Countryside", "Farm stay", 6500, 2, "Chondhi", "Tucked among mango and coconut trees, this welcoming farmhouse is all about garden breakfasts and unhurried days."),
    ("Alibaug", "White Sands · your private coastal villa", "Luxe", "Villa", 21800, 5, "Mandwa", "A short drive from the jetty, this expansive villa brings together a private pool, beautiful suites and shaded garden corners."),
    ("Alibaug", "Frangipani · a pool villa for slow weekends", "Pools", "Villa", 8700, 3, "Nagaon", "Flowering trees frame a secluded swimming pool, with a sheltered outdoor table made for long conversations."),
    ("Manali", "Pine & Peak · a Himalayan wood cabin", "Cabins", "Cabin", 4600, 2, "Old Manali", "Wake to mountain air and pine-scented mornings, then wander down to Old Manali's cafés and forest paths."),
    ("Manali", "The Mountain Window · snow-capped views", "Amazing views", "Cottage", 6100, 2, "Naggar", "Wide windows frame the peaks, while cosy reading corners and a sunny balcony keep you comfortable after a day outdoors."),
    ("Manali", "Applewood · a cabin in the orchard", "Countryside", "Cabin", 3900, 1, "Vashisht", "A small orchard surrounds this timber retreat, with a peaceful deck and walking routes through nearby mountain villages."),
    ("Jaipur", "Gulabi Haveli · a little palace of your own", "Luxe", "Haveli", 10800, 3, "Civil Lines", "Hand-painted details, arched doorways and a private courtyard bring the romance of Jaipur into a welcoming family home."),
    ("Jaipur", "The Pink Courtyard · craft, colour and calm", "Design", "Haveli", 5600, 2, "Bani Park", "Block-printed textiles and locally made furniture fill a restful retreat, within easy reach of the Pink City's landmarks."),
    ("Jaipur", "Aravalli House · a desert garden retreat", "Countryside", "Villa", 8200, 3, "Kukas", "Leave the city behind for a garden villa in the Aravalli foothills, with golden evenings and open skies."),
    ("Udaipur", "Lake Song · a room with a royal view", "Amazing views", "Apartment", 7600, 2, "Lake Pichola", "Sip your morning chai above Lake Pichola and explore the old city's lanes before returning to your private terrace."),
    ("Udaipur", "The Marble House · lakeside quiet luxury", "Luxe", "Villa", 14200, 3, "Fateh Sagar", "Cool marble, soft linens and an intimate courtyard create a serene base near Udaipur's beautiful lakes and gardens."),
]

CITY_DATA = {
    "Goa": ("Goa", 15.553, 73.758),
    "Lonavala": ("Maharashtra", 18.754, 73.407),
    "Mumbai": ("Maharashtra", 19.076, 72.878),
    "Alibaug": ("Maharashtra", 18.642, 72.872),
    "Manali": ("Himachal Pradesh", 32.240, 77.189),
    "Jaipur": ("Rajasthan", 26.912, 75.787),
    "Udaipur": ("Rajasthan", 24.585, 73.713),
}


def photo_url(photo_id):
    return f"https://images.unsplash.com/photo-{photo_id}?auto=format&fit=crop&w=1600&q=85"


def seed_database(connection):
    today = date.today()
    now = datetime.now(timezone.utc).isoformat()
    users = [
        (1, "Aarav Sharma", "https://i.pravatar.cc/160?img=12", 0, 2020, "Always looking for a slower weekend, a beautiful view and a really good local breakfast."),
        (2, "Meera Kapoor", "https://i.pravatar.cc/160?img=47", 1, 2016, "Designer, traveller and your host. I love sharing thoughtful homes and the little places that make each neighbourhood special."),
        (3, "Rohan Desai", "https://i.pravatar.cc/160?img=11", 1, 2018, "A mountain person with a soft spot for the coast. Happy to help you discover the best trails, cafés and hidden corners."),
        (4, "Ananya Rao", "https://i.pravatar.cc/160?img=44", 0, 2021, "Collecting memories from small towns, independent stays and weekends by the sea."),
    ]
    connection.executemany("INSERT INTO users (id,name,avatar,is_host,joined_year,about) VALUES (?,?,?,?,?,?)", users)
    unique_photos = list(dict.fromkeys(PHOTO_IDS))
    comments = [
        "Such a lovely place to slow down. The home was spotless, the beds were comfortable and our host's local recommendations made the trip.",
        "Even better than the pictures. We especially loved the natural light and peaceful mornings. Check-in was effortless and we'd happily return.",
        "A really thoughtful stay, from the well-equipped kitchen to the little welcome note. A great base for exploring and a lovely space to come back to.",
        "We came for a long weekend and wished we'd booked a week. Everything felt considered, and the host was warm, responsive and full of useful tips.",
        "Beautifully designed, quiet and exactly what we needed. Plenty of room to relax together, with excellent places to eat nearby.",
        "The setting is wonderful and the home has so much character. Clear directions and easy communication made the whole stay feel relaxed.",
        "A memorable little escape. The rooms were airy, the neighbourhood was welcoming and we felt at home from the moment we arrived.",
    ]
    for index, home in enumerate(HOMES):
        city, title, category, property_type, rate, bedrooms, neighborhood, detail = home
        state, lat, lng = CITY_DATA[city]
        amenities = ["Wifi", "Kitchen", "Free parking", "Air conditioning", "TV", "Hot water", "Essentials"]
        if category in ("Pools", "Luxe") or (property_type == "Villa" and index % 2 == 0):
            amenities.append("Pool")
        if city in ("Manali", "Lonavala"):
            amenities.extend(["Mountain view", "Garden", "Outdoor dining area"])
        if category == "Beachfront":
            amenities.extend(["Beach access", "Ocean view"])
        if index % 3 == 0:
            amenities.extend(["Pet friendly", "Washer"])
        if index % 2 == 0:
            amenities.append("Dedicated workspace")
        photos = [photo_url(unique_photos[(index + offset) % len(unique_photos)]) for offset in (0, 7, 14, 23, 31)]
        review_count = 4 + index % 4
        ratings = [5] * review_count
        if index % 5:
            ratings[-1] = 4
        values = {
            "host_id": 2 if index % 3 else 3,
            "title": title,
            "description": detail + "\n\nThe space\nMake yourself at home with comfortable bedrooms, a fully equipped kitchen and inviting indoor-outdoor spaces. Fresh linens, reliable Wi-Fi and thoughtful essentials are all included.\n\nYour stay\nYour host will share personal recommendations and simple check-in instructions before you arrive. This is an entire private home, so you can settle in and enjoy it at your own pace.",
            "city": city, "state": state, "country": "India", "location": f"{neighborhood}, {city}",
            "category": category, "property_type": property_type,
            "price_per_night": rate, "cleaning_fee": 500 + bedrooms * 250,
            "service_fee_percent": 12, "max_guests": bedrooms * 2 + (1 if index % 4 == 0 else 0),
            "bedrooms": bedrooms, "beds": bedrooms + (1 if bedrooms > 2 else 0), "bathrooms": bedrooms,
            "amenities": json.dumps(amenities), "photos": json.dumps(photos),
            "rating": round(sum(ratings) / len(ratings), 2), "review_count": review_count,
            "is_guest_favorite": index % 4 != 3, "is_superhost": True,
            "latitude": round(lat + ((index % 5) - 2) * 0.009, 6),
            "longitude": round(lng + ((index % 7) - 3) * 0.008, 6),
        }
        columns = ", ".join(values)
        placeholders = ", ".join("?" for _ in values)
        cursor = connection.execute(f"INSERT INTO listings ({columns}) VALUES ({placeholders})", list(values.values()))
        listing_id = cursor.lastrowid
        for j, rating in enumerate(ratings):
            # Reviews never come from the home's own host.
            reviewer = [1, 4, 2 if values["host_id"] == 3 else 3][j % 3]
            connection.execute(
                "INSERT INTO reviews (listing_id,user_id,rating,comment,created_at) VALUES (?,?,?,?,?)",
                (listing_id, reviewer, rating, comments[(index + j) % len(comments)], (today - timedelta(days=12 + j * 17 + index)).isoformat()),
            )

    for index, listing_id in enumerate((1, 2, 9, 11, 17, 23, 29, 35)):
        listing = connection.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone()
        start = today + timedelta(days=7 + index * 4)
        nights = 2 + index % 3
        subtotal = Decimal(str(listing["price_per_night"])) * nights
        cleaning = Decimal(str(listing["cleaning_fee"]))
        service = (subtotal * Decimal(str(listing["service_fee_percent"])) / 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        connection.execute(
            """INSERT INTO bookings (listing_id,user_id,check_in,check_out,guests,nights,subtotal,
            cleaning_fee,service_fee,total,status,confirmation_code,payment_method,created_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (listing_id, 1 if index % 2 == 0 else 4, start.isoformat(), (start + timedelta(days=nights)).isoformat(),
             min(2 + index % 3, listing["max_guests"]), nights, float(subtotal), float(cleaning), float(service),
             float(subtotal + cleaning + service), "confirmed", f"HMDEMO{index + 1:04d}", "card", now),
        )
    connection.executemany("INSERT INTO wishlist(user_id,listing_id) VALUES (?,?)", [(1, 1), (1, 9), (1, 23), (4, 4), (4, 31)])
