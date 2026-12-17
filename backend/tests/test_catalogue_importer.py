"""Purpose: Test importer normalization, relationship checks, and validation gates.
Libraries: pytest and Python standard library (json, zipfile).
Algorithms: Small ZIP fixtures exercise valid and invalid stable-ID relationships.
Data flow: Fixture ZIP -> loader -> assertions on collection batches and validation errors.
Customize: Add regression cases whenever catalogue mapping rules change.
"""
import json
from zipfile import ZipFile

from app.services.catalogue_importer import load_catalogue_zip


def make_zip(path, invalid_link=False):
    """Create a minimal source ZIP with linked brand/model/variant/colour data."""
    brand = {"market": "India", "brands": [{"id": 1, "name": "Example", "slug": "example"}]}
    compatible = ["missing-variant"] if invalid_link else ["example-base"]
    cars = {"brand_id": 1, "models": [{
        "id": "example-model", "name": "Example Model", "body_type": "Hatchback",
        "status": "on_sale", "price_min": 500000, "price_max": 600000,
        "image_url": "https://example.test/car.jpg",
        "variants": [{"variant_id": "example-base", "variant_name": "Base",
            "fuel_type": "Petrol", "transmission": "Manual",
            "ex_showroom_price_inr": 500000, "specs": {"engine_cc": 1000},
            "features": {"safety": {"abs": True}}, "source_url": "https://example.test"}],
        "colours": [{"colour_id": "example-white", "name": "White",
            "hex": "#FFFFFF", "available_in_variants": compatible}],
        "gallery": [{"image_id": "gallery-1", "image_url": "https://example.test/gallery.jpg",
            "category": "exterior", "title": "Side", "source": "test", "verified": True}],
    }]}
    with ZipFile(path, "w") as archive:
        archive.writestr("project/data/india_car_brands.json", json.dumps(brand))
        archive.writestr("project/data/cars_1.json", json.dumps(cars))


def test_valid_catalogue_normalizes_entities(tmp_path):
    """Stable IDs and parent links survive normalization."""
    source = tmp_path / "catalogue.zip"
    make_zip(source)
    bundle = load_catalogue_zip(str(source))
    assert bundle.valid
    assert bundle.counts["brands"] == 1
    assert bundle.counts["models"] == 1
    assert bundle.counts["variants"] == 1
    assert bundle.counts["colours"] == 1
    assert bundle.counts["specifications"] == 1
    assert bundle.counts["features"] == 1
    assert bundle.counts["prices"] == 1
    assert bundle.counts["media"] == 2
    assert bundle.documents["variants"][0]["model_id"] == "example-model"


def test_unknown_colour_variant_reference_blocks_import(tmp_path):
    """Broken colour-to-variant references block the import before any DB write."""
    source = tmp_path / "catalogue.zip"
    make_zip(source, invalid_link=True)
    bundle = load_catalogue_zip(str(source))
    assert not bundle.valid
    assert any("unknown variants" in error for error in bundle.errors)
