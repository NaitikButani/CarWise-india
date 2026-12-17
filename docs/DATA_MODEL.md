# CarWise India V2 — Initial Catalogue Data Model

## Purpose
This document records the initial MongoDB document shape expected by the read-only API. It is a starting contract, not a destructive migration or a claim that the Atlas database has already been changed.

## Libraries and data flow
The backend uses PyMongo to read documents from the `cars` collection. React requests a catalogue page; FastAPI applies search/filter/sort and returns JSON documents with Mongo `_id` represented as a string.

## Suggested document shape

```json
{
  "make": "Maruti Suzuki",
  "model": "Swift",
  "variant": "ZXi+",
  "fuel": "Petrol",
  "transmission": "Manual",
  "body_type": "Hatchback",
  "price": 899000,
  "ex_showroom_price": 899000,
  "seating_capacity": 5,
  "is_active": true
}
```

## Algorithms and indexes
- Search is case-insensitive across `make`, `brand`, `model`, and `variant`.
- Fuel is matched case-insensitively as an exact value.
- Sorting currently supports `price_asc`, `price_desc`, and `name_asc`.
- Recommended future indexes: `{ make: 1, model: 1 }`, `{ fuel: 1 }`, and `{ price: 1 }` after confirming actual query patterns.

## Customization
Agree on canonical field names before importing the old catalogue. If the existing source data uses different names, normalize it in an import script rather than scattering field-name aliases across frontend components. No Atlas collections are modified by this backend foundation.
