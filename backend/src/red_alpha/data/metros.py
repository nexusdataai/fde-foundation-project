"""Major U.S. metros and the airports this prototype will check.

Unknown cities fail closed. The table is intentionally small so a route like
"New York → San Francisco" resolves without a paid geocoder.
"""

from __future__ import annotations

import re
from datetime import date, timedelta
from typing import Any

AIRPORTS: dict[str, dict[str, Any]] = {
    "EWR": {"name": "Newark", "city": "New York", "lat": 40.6895, "lon": -74.1745},
    "JFK": {"name": "JFK", "city": "New York", "lat": 40.6413, "lon": -73.7781},
    "LGA": {"name": "LaGuardia", "city": "New York", "lat": 40.7769, "lon": -73.8740},
    "SFO": {"name": "San Francisco", "city": "San Francisco", "lat": 37.6213, "lon": -122.3790},
    "OAK": {"name": "Oakland", "city": "San Francisco", "lat": 37.7213, "lon": -122.2207},
    "ORD": {"name": "O'Hare", "city": "Chicago", "lat": 41.9742, "lon": -87.9073},
    "MDW": {"name": "Midway", "city": "Chicago", "lat": 41.7868, "lon": -87.7522},
    "DEN": {"name": "Denver", "city": "Denver", "lat": 39.8561, "lon": -104.6737},
    "LAX": {"name": "Los Angeles", "city": "Los Angeles", "lat": 33.9416, "lon": -118.4085},
    "BUR": {"name": "Burbank", "city": "Los Angeles", "lat": 34.2007, "lon": -118.3585},
    "BOS": {"name": "Boston", "city": "Boston", "lat": 42.3656, "lon": -71.0096},
    "MIA": {"name": "Miami", "city": "Miami", "lat": 25.7959, "lon": -80.2870},
    "FLL": {"name": "Fort Lauderdale", "city": "Miami", "lat": 26.0726, "lon": -80.1527},
    "SEA": {"name": "Seattle", "city": "Seattle", "lat": 47.4502, "lon": -122.3088},
    "ATL": {"name": "Atlanta", "city": "Atlanta", "lat": 33.6407, "lon": -84.4277},
    "DFW": {"name": "Dallas/Fort Worth", "city": "Dallas", "lat": 32.8998, "lon": -97.0403},
    "DAL": {"name": "Dallas Love", "city": "Dallas", "lat": 32.8471, "lon": -96.8518},
    "IAH": {"name": "Houston Intercontinental", "city": "Houston", "lat": 29.9902, "lon": -95.3368},
    "HOU": {"name": "Houston Hobby", "city": "Houston", "lat": 29.6454, "lon": -95.2789},
    "DCA": {"name": "Reagan", "city": "Washington", "lat": 38.8512, "lon": -77.0402},
    "IAD": {"name": "Dulles", "city": "Washington", "lat": 38.9531, "lon": -77.4565},
    "BWI": {"name": "Baltimore", "city": "Washington", "lat": 39.1774, "lon": -76.6684},
    "PHX": {"name": "Phoenix", "city": "Phoenix", "lat": 33.4373, "lon": -112.0078},
    "LAS": {"name": "Las Vegas", "city": "Las Vegas", "lat": 36.0840, "lon": -115.1537},
    "MSP": {"name": "Minneapolis", "city": "Minneapolis", "lat": 44.8848, "lon": -93.2223},
    "DTW": {"name": "Detroit", "city": "Detroit", "lat": 42.2162, "lon": -83.3554},
    "PHL": {"name": "Philadelphia", "city": "Philadelphia", "lat": 39.8744, "lon": -75.2424},
    "CLT": {"name": "Charlotte", "city": "Charlotte", "lat": 35.2144, "lon": -80.9473},
    "MCO": {"name": "Orlando", "city": "Orlando", "lat": 28.4312, "lon": -81.3081},
    "SAN": {"name": "San Diego", "city": "San Diego", "lat": 32.7338, "lon": -117.1933},
    "PDX": {"name": "Portland", "city": "Portland", "lat": 45.5898, "lon": -122.5951},
    "AUS": {"name": "Austin", "city": "Austin", "lat": 30.1975, "lon": -97.6664},
    "BNA": {"name": "Nashville", "city": "Nashville", "lat": 36.1263, "lon": -86.6774},
    "SLC": {"name": "Salt Lake City", "city": "Salt Lake City", "lat": 40.7899, "lon": -111.9791},
    "TPA": {"name": "Tampa", "city": "Tampa", "lat": 27.9755, "lon": -82.5332},
    "STL": {"name": "St. Louis", "city": "St. Louis", "lat": 38.7487, "lon": -90.3700},
    "MCI": {"name": "Kansas City", "city": "Kansas City", "lat": 39.2976, "lon": -94.7139},
    "RDU": {"name": "Raleigh", "city": "Raleigh", "lat": 35.8801, "lon": -78.7880},
    "MSY": {"name": "New Orleans", "city": "New Orleans", "lat": 29.9911, "lon": -90.2592},
    "HNL": {"name": "Honolulu", "city": "Honolulu", "lat": 21.3187, "lon": -157.9225},
    "ANC": {"name": "Anchorage", "city": "Anchorage", "lat": 61.1743, "lon": -149.9962},
}

# ICAO prefixes that are not the continental "K".
_ICAO = {"HNL": "PHNL", "ANC": "PANC"}

METROS: list[dict[str, Any]] = [
    {"label": "New York", "aliases": ["new york", "new york city", "nyc", "manhattan"], "airports": ["EWR", "JFK", "LGA"], "alternates": []},
    {"label": "San Francisco", "aliases": ["san francisco", "sf", "bay area"], "airports": ["SFO"], "alternates": ["OAK"]},
    {"label": "Chicago", "aliases": ["chicago", "chi"], "airports": ["ORD"], "alternates": ["MDW"]},
    {"label": "Denver", "aliases": ["denver"], "airports": ["DEN"], "alternates": []},
    {"label": "Los Angeles", "aliases": ["los angeles", "la"], "airports": ["LAX"], "alternates": ["BUR"]},
    {"label": "Boston", "aliases": ["boston"], "airports": ["BOS"], "alternates": []},
    {"label": "Miami", "aliases": ["miami"], "airports": ["MIA"], "alternates": ["FLL"]},
    {"label": "Seattle", "aliases": ["seattle"], "airports": ["SEA"], "alternates": []},
    {"label": "Atlanta", "aliases": ["atlanta"], "airports": ["ATL"], "alternates": []},
    {"label": "Dallas", "aliases": ["dallas", "dfw"], "airports": ["DFW"], "alternates": ["DAL"]},
    {"label": "Houston", "aliases": ["houston"], "airports": ["IAH"], "alternates": ["HOU"]},
    {"label": "Washington", "aliases": ["washington", "washington dc", "dc"], "airports": ["DCA", "IAD", "BWI"], "alternates": []},
    {"label": "Phoenix", "aliases": ["phoenix"], "airports": ["PHX"], "alternates": []},
    {"label": "Las Vegas", "aliases": ["las vegas", "vegas"], "airports": ["LAS"], "alternates": []},
    {"label": "Minneapolis", "aliases": ["minneapolis", "twin cities"], "airports": ["MSP"], "alternates": []},
    {"label": "Detroit", "aliases": ["detroit"], "airports": ["DTW"], "alternates": []},
    {"label": "Philadelphia", "aliases": ["philadelphia", "philly"], "airports": ["PHL"], "alternates": []},
    {"label": "Charlotte", "aliases": ["charlotte"], "airports": ["CLT"], "alternates": []},
    {"label": "Orlando", "aliases": ["orlando"], "airports": ["MCO"], "alternates": []},
    {"label": "San Diego", "aliases": ["san diego"], "airports": ["SAN"], "alternates": []},
    {"label": "Portland", "aliases": ["portland"], "airports": ["PDX"], "alternates": []},
    {"label": "Austin", "aliases": ["austin"], "airports": ["AUS"], "alternates": []},
    {"label": "Nashville", "aliases": ["nashville"], "airports": ["BNA"], "alternates": []},
    {"label": "Salt Lake City", "aliases": ["salt lake city", "salt lake"], "airports": ["SLC"], "alternates": []},
    {"label": "Tampa", "aliases": ["tampa"], "airports": ["TPA"], "alternates": []},
    {"label": "St. Louis", "aliases": ["st louis", "saint louis"], "airports": ["STL"], "alternates": []},
    {"label": "Kansas City", "aliases": ["kansas city"], "airports": ["MCI"], "alternates": []},
    {"label": "Raleigh", "aliases": ["raleigh"], "airports": ["RDU"], "alternates": []},
    {"label": "New Orleans", "aliases": ["new orleans"], "airports": ["MSY"], "alternates": []},
    {"label": "Honolulu", "aliases": ["honolulu"], "airports": ["HNL"], "alternates": []},
    {"label": "Anchorage", "aliases": ["anchorage"], "airports": ["ANC"], "alternates": []},
]

_STATES = {
    "al", "ak", "az", "ar", "ca", "co", "ct", "dc", "de", "fl", "ga", "hi", "ia", "id", "il", "in",
    "ks", "ky", "la", "ma", "md", "me", "mi", "mn", "mo", "ms", "mt", "nc", "nd", "ne", "nh", "nj",
    "nm", "nv", "ny", "oh", "ok", "or", "pa", "ri", "sc", "sd", "tn", "tx", "ut", "va", "vt", "wa",
    "wi", "wv", "wy",
}

_WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


def icao(code: str) -> str:
    code = code.upper()
    return _ICAO.get(code, f"K{code}")


def airport_point(code: str) -> dict[str, Any]:
    meta = AIRPORTS.get(code.upper())
    if not meta:
        raise ValueError(f"Unknown airport {code}.")
    return meta


def _normalize(text: str) -> str:
    raw = text.lower().strip().replace(".", "")
    raw = re.sub(r"[,/]+", " ", raw)
    raw = re.sub(r"\s+", " ", raw).strip()
    parts = raw.split(" ")
    if len(parts) >= 2 and parts[-1] in _STATES:
        raw = " ".join(parts[:-1])
    return raw


def resolve_place(text: str) -> dict[str, Any]:
    """Resolve a city name or airport code. Raises ValueError if it is not in the table."""
    cleaned = text.strip()
    if not cleaned:
        raise ValueError("Enter a U.S. city or airport.")
    code = re.sub(r"[^A-Za-z]", "", cleaned).upper()
    if len(code) == 3 and code in AIRPORTS and _normalize(cleaned) == code.lower():
        meta = AIRPORTS[code]
        return {
            "label": meta["name"],
            "airports": [code],
            "alternates": [],
        }
    key = _normalize(cleaned)
    for metro in METROS:
        if key == metro["label"].lower() or key in metro["aliases"]:
            return {
                "label": metro["label"],
                "airports": list(metro["airports"]),
                "alternates": list(metro["alternates"]),
            }
    known = ", ".join(m["label"] for m in METROS[:8])
    raise ValueError(
        f"Unknown city '{cleaned}'. This prototype covers major U.S. airports only "
        f"(for example {known})."
    )


def resolve_when(text: str, today: date | None = None) -> tuple[str, date]:
    """Turn 'tomorrow', a weekday, 'in 3 days', or YYYY-MM-DD into a travel date."""
    today = today or date.today()
    raw = text.strip().lower()
    if not raw:
        raise ValueError("Enter a travel date, such as tomorrow or YYYY-MM-DD.")
    if raw in {"today", "tonight"}:
        return raw, today
    if raw == "tomorrow":
        return "tomorrow", today + timedelta(days=1)
    plus = re.fullmatch(r"in (\d+) days?", raw)
    if plus:
        return raw, today + timedelta(days=int(plus.group(1)))
    if raw in _WEEKDAYS:
        target = _WEEKDAYS.index(raw)
        delta = (target - today.weekday()) % 7
        return raw, today + timedelta(days=delta)
    try:
        return raw, date.fromisoformat(raw)
    except ValueError:
        pass
    raise ValueError("Could not read that date. Try today, tomorrow, a weekday, or YYYY-MM-DD.")
