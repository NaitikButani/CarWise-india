"""
JSON DATA VALIDATION SCRIPT (Requirement 2)
Checks `/data/india_car_brands.json` and every `/data/cars_[brand_id].json` for:
1. Broken JSON syntax
2. Missing or zero/negative ex-showroom / model min-max prices
3. Duplicate IDs (brand_id, model.id, variant_id, colour_id)
4. Colours referencing non-existent variant IDs in `available_in_variants`
5. Invalid finish / status fields
Run with: `python validate_data.py`
"""

import json
import sys
from pathlib import Path

ROOT_DATA_DIR = Path(__file__).resolve().parents[1] / "data"
BRANDS_FILE = ROOT_DATA_DIR / "india_car_brands.json"
VALID_FINISHES = {"solid", "metallic", "pearl", "matte", "satin", "special"}
VALID_STATUSES = {"on_sale", "upcoming"}


def validate_catalog() -> int:
    errors: list[str] = []
    warnings: list[str] = []

    if not BRANDS_FILE.exists():
        print(f"[ERROR] Missing brands directory file: {BRANDS_FILE}")
        return 1

    try:
        brands_data = json.loads(BRANDS_FILE.read_text(encoding="utf-8-sig"))
    except json.JSONDecodeError as exc:
        print(f"[ERROR] Broken JSON in {BRANDS_FILE.name}: {exc}")
        return 1

    brands = brands_data.get("brands", [])
    seen_brand_ids: set[int] = set()
    seen_model_ids: set[str] = set()
    seen_variant_ids: set[str] = set()
    total_models = 0
    total_variants = 0
    total_colours = 0

    for brand_entry in brands:
        bid = brand_entry.get("id")
        bname = brand_entry.get("name")
        if bid in seen_brand_ids:
            errors.append(f"Duplicate brand_id {bid} in india_car_brands.json")
        seen_brand_ids.add(bid)

        brand_file = ROOT_DATA_DIR / f"cars_{bid}.json"
        if not brand_file.exists():
            errors.append(f"Missing brand file: {brand_file.name} for brand '{bname}'")
            continue

        try:
            bdoc = json.loads(brand_file.read_text(encoding="utf-8-sig"))
        except json.JSONDecodeError as exc:
            errors.append(f"{brand_file.name}: Broken JSON -> {exc}")
            continue

        if bdoc.get("brand_id") != bid:
            errors.append(f"{brand_file.name}: brand_id mismatch ({bdoc.get('brand_id')} != {bid})")

        models = bdoc.get("models")
        if not isinstance(models, list):
            errors.append(f"{brand_file.name}: 'models' must be a list")
            continue

        for m in models:
            total_models += 1
            mid = m.get("id")
            if not mid:
                errors.append(f"{brand_file.name}: model missing 'id'")
            elif mid in seen_model_ids:
                errors.append(f"{brand_file.name}: duplicate model id '{mid}'")
            else:
                seen_model_ids.add(mid)

            status = m.get("status")
            if status not in VALID_STATUSES:
                errors.append(f"{brand_file.name} ({mid}): invalid status '{status}'")

            price_status = m.get("price_status") or "verified"
            pmin = m.get("price_min")
            pmax = m.get("price_max")
            if price_status != "tba_seed" and (pmin is None or pmax is None or pmin <= 0 or pmax <= 0):
                errors.append(f"{brand_file.name} ({mid}): missing or non-positive price_min/price_max")

            variants = m.get("variants") or []
            if not variants:
                warnings.append(f"{brand_file.name} ({mid}): has 0 variants")

            model_variant_ids: set[str] = set()
            variant_prices: list[int] = []

            for v in variants:
                total_variants += 1
                vid = v.get("variant_id")
                if not vid:
                    errors.append(f"{brand_file.name} ({mid}): variant missing 'variant_id'")
                elif vid in seen_variant_ids:
                    errors.append(f"{brand_file.name} ({mid}): duplicate variant_id '{vid}'")
                else:
                    seen_variant_ids.add(vid)
                    model_variant_ids.add(vid)

                price = v.get("ex_showroom_price_inr")
                if price_status == "tba_seed":
                    if price is None or not isinstance(price, (int, float)) or price < 0:
                        errors.append(f"{brand_file.name} ({mid}/{vid}): invalid negative/null price on tba_seed")
                    elif price > 0:
                        variant_prices.append(int(price))
                else:
                    if price is None or not isinstance(price, (int, float)) or price <= 0:
                        errors.append(f"{brand_file.name} ({mid}/{vid}): missing or non-positive ex_showroom_price_inr")
                    else:
                        variant_prices.append(int(price))

                for req_key in ("specs", "features"):
                    if not isinstance(v.get(req_key), dict):
                        errors.append(f"{brand_file.name} ({mid}/{vid}): missing nested '{req_key}' object")

            if variant_prices and pmin is not None and pmax is not None:
                if min(variant_prices) != pmin or max(variant_prices) != pmax:
                    warnings.append(
                        f"{brand_file.name} ({mid}): price_min/price_max ({pmin}/{pmax}) != actual variant min/max ({min(variant_prices)}/{max(variant_prices)})"
                    )

            seen_colour_ids: set[str] = set()
            for c in m.get("colours") or []:
                total_colours += 1
                cid = c.get("colour_id")
                if not cid:
                    errors.append(f"{brand_file.name} ({mid}): colour missing 'colour_id'")
                elif cid in seen_colour_ids:
                    errors.append(f"{brand_file.name} ({mid}): duplicate colour_id '{cid}'")
                else:
                    seen_colour_ids.add(cid)

                finish = c.get("finish")
                if finish not in VALID_FINISHES:
                    errors.append(f"{brand_file.name} ({mid}/{cid}): invalid finish '{finish}'")

                linked_variants = c.get("available_in_variants") or []
                for lvid in linked_variants:
                    if lvid not in model_variant_ids:
                        errors.append(
                            f"{brand_file.name} ({mid}/{cid}): colour links to non-existent variant_id '{lvid}'"
                        )

    print("=== CarWise JSON Data Validation Summary ===")
    print(f"Brands checked : {len(brands)}")
    print(f"Models checked : {total_models}")
    print(f"Variants check : {total_variants}")
    print(f"Colours checked: {total_colours}")
    print(f"Warnings       : {len(warnings)}")
    print(f"Errors         : {len(errors)}")

    for w in warnings[:20]:
        print(f"  [WARN] {w}")
    for e in errors[:50]:
        print(f"  [ERR]  {e}")

    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(validate_catalog())
