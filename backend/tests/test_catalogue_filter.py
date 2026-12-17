"""Purpose: Verify safe catalogue filter construction without requiring a live MongoDB.
Libraries: pytest runs assertions against the pure filter-building function.
Algorithm under test: literal case-insensitive search plus optional exact fuel matching.
Customize: add cases when new catalogue search fields or filters are introduced.
"""
from app.routers.cars import build_catalogue_filter


def test_empty_filters_match_everything():
    assert build_catalogue_filter(None, None) == {}


def test_search_is_escaped_and_checks_catalogue_fields():
    query = build_catalogue_filter("a.b", None)
    assert query["$or"][0]["make"]["$regex"] == r"a\.b"
    assert query["$or"][-1].get("variant") is not None


def test_search_and_fuel_are_combined():
    query = build_catalogue_filter("swift", "petrol")
    assert "$and" in query
    assert query["$and"][1]["fuel"]["$regex"] == "^petrol$"
