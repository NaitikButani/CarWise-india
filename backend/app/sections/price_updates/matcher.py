"""
SECTION 12B: VARIANT MATCHING ALGORITHM
======================================
Summary of what this module does:
Matches each incoming `IncomingPriceRecord` to an exact variant in your catalog:
1. Priority 1 (Exact ID): matches `incoming.variant_id` against `car.id`.
2. Priority 2 (Normalized Composite Key): normalizes `(brand, model, variant_name)`
   with Indian brand aliases (`Maruti` <-> `Maruti Suzuki`, `MG` <-> `MG Motor`),
   strips symbols, and unifies `+` -> `plus`.
3. Safety Rule: if no confident unique match exists, returns `None` so the updater
   logs the row in `price_unmatched` and never updates the wrong variant.
"""

from __future__ import annotations

import re
from typing import Optional

from app.shared.models import Car, IncomingPriceRecord

_BRAND_ALIASES: dict[str, str] = {
    "maruti": "maruti suzuki",
    "suzuki": "maruti suzuki",
    "maruti suzuki": "maruti suzuki",
    "mg": "mg motor",
    "mg motor": "mg motor",
    "mercedes": "mercedes benz",
    "mercedes-benz": "mercedes benz",
    "vw": "volkswagen",
    "skoda": "skoda",
    "škoda": "skoda",
    "citroen": "citroen",
    "citroën": "citroen",
}


def normalize_token(text: str) -> str:
    """Lowercase, expand `+` -> `plus`, remove non-alphanumeric chars, and trim."""
    cleaned = (text or "").lower().replace("+", " plus ")
    cleaned = re.sub(r"[^a-z0-9]+", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def normalize_brand(brand: str) -> str:
    """Canonicalize brand names so minor alias variations match reliably."""
    norm = normalize_token(brand)
    return _BRAND_ALIASES.get(norm, norm)


class VariantMatcher:
    """Builds O(1) lookup tables over all loaded car variants."""

    def __init__(self, cars: list[Car]) -> None:
        self.by_id: dict[str, Car] = {c.id.strip().lower(): c for c in cars}
        self.by_key: dict[tuple[str, str, str], list[Car]] = {}
        for car in cars:
            key = (
                normalize_brand(car.brand),
                normalize_token(car.model),
                normalize_token(car.variant),
            )
            self.by_key.setdefault(key, []).append(car)

    def match(self, incoming: IncomingPriceRecord) -> Optional[Car]:
        """Return a uniquely matched `Car` variant, or `None` if unmatched/ambiguous."""
        # Step 1: Exact `variant_id` lookup
        if incoming.variant_id:
            found = self.by_id.get(incoming.variant_id.strip().lower())
            if found:
                return found

        # Step 2: Normalized `(brand, model, variant_name)` lookup (must be unambiguous)
        if incoming.brand and incoming.model and incoming.variant_name:
            key = (
                normalize_brand(incoming.brand),
                normalize_token(incoming.model),
                normalize_token(incoming.variant_name),
            )
            matches = self.by_key.get(key) or []
            if len(matches) == 1:
                return matches[0]

        # Step 3: No confident match -> logged to `price_unmatched`
        return None

