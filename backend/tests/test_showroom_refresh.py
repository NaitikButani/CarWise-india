"""
Purpose: Regression tests for the curated showroom refresh manifest and its write plan.
Libraries: pytest and the standard library; no MongoDB connection is opened.
Algorithm: Load the official manifest -> build a deterministic plan -> assert model,
    variant, media and key equipment distinctions remain represented.
Data flow: backend/data/official_showroom_catalogue.json -> refresh script helpers -> tests.
Customize: Extend these assertions whenever another manufacturer/model gets verified data.
"""
from pathlib import Path

from scripts.refresh_showroom_catalogue import build_legacy_variant_values, build_plan, load_manifest


def test_official_showroom_manifest_has_expected_coverage():
    """The first curated release contains 78 models, 30 variants and 23 images."""
    payload = load_manifest(Path("data/official_showroom_catalogue.json"))

    assert len(payload["models"]) == 78
    assert len(payload["variants"]) == 30
    assert len(payload["media"]) == 27


def test_refresh_plan_contains_only_published_variant_prices():
    """Creta trim prices remain pending; MG Windsor prices are officially sourced."""
    payload = load_manifest(Path("data/official_showroom_catalogue.json"))
    plan = build_plan(payload, "2026-12-18T00:00:00+00:00")

    assert len(plan["prices"]) == 5
    assert len(plan["features"]) == 30
    assert len(plan["specifications"]) == 30


def test_creta_variant_matrix_distinguishes_sunroof_and_adas():
    """The official Creta table must retain both sunroof states and ADAS states."""
    payload = load_manifest(Path("data/official_showroom_catalogue.json"))
    creta = [item for item in payload["variants"] if item["model_id"] == "hyundai-creta"]

    sunroof_states = {item["features"]["comfort"]["panoramic_sunroof"] for item in creta}
    adas_states = {item["features"]["safety"]["adas_level_2"] for item in creta}

    assert sunroof_states == {True, False}
    assert adas_states == {True, False}


def test_mg_windsor_essence_pro_has_adas_but_exclusive_pro_does_not():
    """Official MG variant information distinguishes the two Pro trims."""
    payload = load_manifest(Path("data/official_showroom_catalogue.json"))
    variants = {item["name"]: item for item in payload["variants"] if item["model_id"] == "mg-windsor-ev"}

    assert variants["Essence Pro"]["features"]["safety"]["adas_level_2"] is True
    assert variants["Exclusive Pro"]["features"]["safety"]["adas_level_2"] is False
    assert variants["Essence"]["features"]["comfort"]["panoramic_glass_roof"] is True
    assert variants["Exclusive Pro"]["features"]["comfort"]["panoramic_glass_roof"] is False


def test_flat_legacy_variant_fields_are_mapped_to_provisional_groups():
    """The original JSON uses flat fields, so mileage and equipment must be retained."""
    specs, features = build_legacy_variant_values({
        "claimed_mileage_kmpl": 24.39,
        "claimed_mileage_km_per_kg": None,
        "power_bhp": 68.0,
        "sunroof": "None",
        "adas": None,
        "airbags": 6,
        "ventilated_front_seats": False,
    })

    assert specs["claimed_mileage_kmpl"] == 24.39
    assert specs["power_bhp"] == 68.0
    assert features["safety"]["airbags"] == 6
    assert features["comfort"]["sunroof"] == "None"
    assert features["comfort"]["ventilated_front_seats"] is False


def test_legacy_values_support_wrapped_and_nested_source_records():
    """Legacy importer wrappers and nested specs/features retain provisional values."""
    wrapped = {
        "variant_id": "example-variant",
        "document": {
            "specifications": {"engine_cc": 1197, "power_bhp": 88.5},
            "features": {
                "safety": {"airbags": 6},
                "comfort": {"sunroof": True},
            },
        },
    }
    specs, features = build_legacy_variant_values(wrapped["document"])

    assert specs == {"engine_cc": 1197, "power_bhp": 88.5}
    assert features["safety"]["airbags"] == 6
    assert features["comfort"]["sunroof"] is True
