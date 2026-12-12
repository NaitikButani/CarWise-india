"""
SECTION 4 & 7 SEARCH ENGINE: FUZZY AUTOCOMPLETE & TYPO AUTOCORRECT
Process summary:
1. Normalize queries and expand common Indian automotive shorthands
   (e.g. `merc` -> `mercedes-benz`, `vw` -> `volkswagen`, `maruti` -> `maruti suzuki`).
2. Score every distinct Brand and every distinct Model using multi-signal fuzzy
   matching (`exact substring`, `word prefix`, and `difflib.SequenceMatcher` ratio
   for transposed/misspelled words like `swfit` -> `Swift`, `mericedes` -> `Mercedes-Benz`).
3. Return grouped `{ corrected_query, brands, cars }` suggestions so typing either a
   brand name OR a car name (even with typos) immediately suggests matching brands
   and car models with INR price ranges and variant counts.
"""

from difflib import SequenceMatcher
import re
from typing import Any, Optional

from app.shared.models import Car

BRAND_ALIASES: dict[str, str] = {
    "merc": "mercedes-benz",
    "merceds": "mercedes-benz",
    "mercedes": "mercedes-benz",
    "mericedes": "mercedes-benz",
    "benz": "mercedes-benz",
    "vw": "volkswagen",
    "volkswagon": "volkswagen",
    "maruti": "maruti suzuki",
    "suzuki": "maruti suzuki",
    "mg": "mg motor",
    "rr": "rolls-royce",
    "mahidra": "mahindra",
    "hundai": "hyundai",
    "hyundia": "hyundai",
    "lambo": "lamborghini",
    "porche": "porsche",
    "skda": "skoda",
    "bmd": "bmw",
    "toyta": "toyota",
}

MODEL_ALIASES: dict[str, str] = {
    "xuv300": "xuv 3xo",
    "3xo": "xuv 3xo",
    "desire": "dzire",
    "swfit": "swift",
    "scropio": "scorpio-n",
    "fortunre": "fortuner",
    "inova": "innova",
    "wagonr": "wagon r",
    "altok10": "alto k10",
    "grand vitara": "grand vitara",
    "vitara": "grand vitara",
}


def _normalize(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", " ", (text or "").lower()).strip()
    return cleaned


def _expand_aliases(norm_query: str) -> str:
    tokens = norm_query.split()
    expanded: list[str] = []
    for tok in tokens:
        if tok in BRAND_ALIASES:
            expanded.append(_normalize(BRAND_ALIASES[tok]))
        elif tok in MODEL_ALIASES:
            expanded.append(_normalize(MODEL_ALIASES[tok]))
        else:
            expanded.append(tok)
    joined = " ".join(expanded)
    if norm_query in MODEL_ALIASES:
        return _normalize(MODEL_ALIASES[norm_query])
    if norm_query in BRAND_ALIASES:
        return _normalize(BRAND_ALIASES[norm_query])
    return joined


def _fuzzy_score(raw_query: str, target_text: str) -> float:
    """
    Score similarity in [0..100] combining exact prefix/substring hits with
    token-level `SequenceMatcher` fuzzy matching for spelling mistakes.
    """
    q = _normalize(raw_query)
    q_exp = _expand_aliases(q)
    t = _normalize(target_text)
    if not q or not t:
        return 0.0

    # Exact & prefix bonuses
    if t == q or t == q_exp:
        return 100.0
    if t.startswith(q) or t.startswith(q_exp):
        return 96.0

    t_words = t.split()
    q_words = q_exp.split()

    # Every word of query matches start of some word in target
    if all(any(tw.startswith(qw) for tw in t_words) for qw in q_words):
        return 92.0

    # Contiguous substring match
    if q in t or q_exp in t:
        return 88.0

    # Token-wise fuzzy similarity for typos (e.g. 'swfit' vs 'swift', 'audi q3' vs 'audi q3')
    word_scores: list[float] = []
    for qw in q_words:
        best_word = max(
            (SequenceMatcher(None, qw, tw).ratio() * 100.0 for tw in t_words),
            default=0.0,
        )
        # Small boost if first letter matches (common typing pattern)
        if any(tw and qw and tw[0] == qw[0] for tw in t_words):
            best_word = min(100.0, best_word + 4.0)
        word_scores.append(best_word)

    avg_token_score = sum(word_scores) / len(word_scores) if word_scores else 0.0
    whole_score = SequenceMatcher(None, q_exp, t).ratio() * 100.0
    return round(max(avg_token_score, whole_score), 1)


def suggest_brands_and_cars(all_cars: list[Car], query: str, limit_brands: int = 4, limit_cars: int = 7) -> dict[str, Any]:
    """
    Generate typo-tolerant Brand + Model suggestions and a smart `corrected_query`
    from the live car catalog.
    """
    q_raw = (query or "").strip()
    if not q_raw:
        return {"query": q_raw, "corrected_query": None, "brands": [], "cars": []}

    # Group cars by brand and by (brand, model)
    brand_stats: dict[str, dict[str, Any]] = {}
    model_groups: dict[tuple[str, str], dict[str, Any]] = {}

    for c in all_cars:
        b_entry = brand_stats.setdefault(
            c.brand,
            {"brand": c.brand, "models": set(), "variant_count": 0},
        )
        b_entry["models"].add(c.model)
        b_entry["variant_count"] += 1

        m_key = (c.brand, c.model)
        m_entry = model_groups.setdefault(
            m_key,
            {
                "rep": c,
                "brand": c.brand,
                "model": c.model,
                "price_min": c.ex_showroom_inr,
                "price_max": c.ex_showroom_inr,
                "variant_count": 0,
                "fuels": set(),
            },
        )
        m_entry["variant_count"] += 1
        m_entry["fuels"].add(c.fuel_type)
        if c.ex_showroom_inr < m_entry["price_min"]:
            m_entry["price_min"] = c.ex_showroom_inr
            if not m_entry["rep"].image_url and c.image_url:
                pass
        if c.ex_showroom_inr > m_entry["price_max"]:
            m_entry["price_max"] = c.ex_showroom_inr
        if not m_entry["rep"].image_url and c.image_url:
            m_entry["rep"] = c

    # 1. Score Brands
    scored_brands: list[dict[str, Any]] = []
    for bname, info in brand_stats.items():
        b_score = _fuzzy_score(q_raw, bname)
        if b_score >= 62.0:
            scored_brands.append(
                {
                    "brand": bname,
                    "model_count": len(info["models"]),
                    "variant_count": info["variant_count"],
                    "score": b_score,
                }
            )
    scored_brands.sort(key=lambda x: (-x["score"], -x["variant_count"], x["brand"]))
    top_brands = scored_brands[:limit_brands]
    best_brand_map = {b["brand"]: b["score"] for b in scored_brands}

    # 2. Score Models (considers model name, "brand model", AND matching brand boost!)
    scored_cars: list[dict[str, Any]] = []
    for (_, _), info in model_groups.items():
        brand_name = info["brand"]
        model_name = info["model"]
        model_only_score = _fuzzy_score(q_raw, model_name)
        full_score = _fuzzy_score(q_raw, f"{brand_name} {model_name}")
        brand_boost = best_brand_map.get(brand_name, 0.0) * 0.92
        final_score = round(max(model_only_score, full_score, brand_boost), 1)

        if final_score >= 60.0:
            rep: Car = info["rep"]
            scored_cars.append(
                {
                    "id": rep.id,
                    "brand": brand_name,
                    "model": model_name,
                    "variant": rep.variant,
                    "fuel_type": " / ".join(sorted(info["fuels"])),
                    "body_type": rep.body_type,
                    "ex_showroom_inr": info["price_min"],
                    "price_min_inr": info["price_min"],
                    "price_max_inr": info["price_max"],
                    "variant_count": info["variant_count"],
                    "image_url": rep.image_url,
                    "score": final_score,
                }
            )

    scored_cars.sort(key=lambda x: (-x["score"], x["price_min_inr"]))
    top_cars = scored_cars[:limit_cars]

    # 3. Determine if we should display a "Did you mean / Auto-corrected" suggestion
    q_norm = _normalize(q_raw)
    corrected_query: Optional[str] = None
    best_brand_top = top_brands[0] if top_brands else None
    best_car_top = top_cars[0] if top_cars else None

    top_candidate_label: Optional[str] = None
    top_candidate_score = 0.0
    if best_brand_top and best_brand_top["score"] >= (best_car_top["score"] if best_car_top else 0.0):
        top_candidate_label = best_brand_top["brand"]
        top_candidate_score = best_brand_top["score"]
    elif best_car_top:
        # Compare pure model score vs full brand+model to suggest the clean corrected phrase
        m_score = _fuzzy_score(q_raw, best_car_top["model"])
        f_score = _fuzzy_score(q_raw, f"{best_car_top['brand']} {best_car_top['model']}")
        top_candidate_label = best_car_top["model"] if m_score >= f_score else f"{best_car_top['brand']} {best_car_top['model']}"
        top_candidate_score = best_car_top["score"]

    if top_candidate_label and top_candidate_score >= 64.0:
        cand_norm = _normalize(top_candidate_label)
        # Propose autocorrect whenever user's text isn't a direct substring/prefix match
        if cand_norm != q_norm and not cand_norm.startswith(q_norm) and q_norm not in cand_norm:
            corrected_query = top_candidate_label

    return {
        "query": q_raw,
        "corrected_query": corrected_query,
        "brands": top_brands,
        "cars": top_cars,
    }


def filter_cars_by_search(cars: list[Car], search: str) -> list[Car]:
    """
    Filter variants by exact/alias substring first; if zero exact hits exist
    (e.g. a user pressed Enter on a typo like 'swfit' or 'mericedes'),
    automatically fall back to the top fuzzy-matched brand/models.
    """
    q_norm = _normalize(search)
    if not q_norm:
        return cars

    q_exp = _expand_aliases(q_norm)
    exact = [
        c
        for c in cars
        if q_norm in _normalize(f"{c.brand} {c.model} {c.variant} {c.body_type} {c.fuel_type}")
        or q_exp in _normalize(f"{c.brand} {c.model} {c.variant} {c.body_type} {c.fuel_type}")
    ]
    if exact:
        return exact

    # Fuzzy fallback so hitting Enter on a misspelled car or brand still works
    suggestions = suggest_brands_and_cars(cars, search, limit_brands=2, limit_cars=6)
    matched_models = {(item["brand"], item["model"]) for item in suggestions["cars"]}
    if matched_models:
        return [c for c in cars if (c.brand, c.model) in matched_models]

    matched_brands = {item["brand"] for item in suggestions["brands"]}
    if matched_brands:
        return [c for c in cars if c.brand in matched_brands]

    return []
