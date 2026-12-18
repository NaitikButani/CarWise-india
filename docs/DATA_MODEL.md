# CarWise India V2 — Normalized catalogue data model

## Purpose
This document describes the normalized MongoDB collections imported into the
separate `carwise_india_v2` database. The original database remains untouched.
The catalogue API is read-only and does not drop, clear or rewrite collections.

## Collections and relationships

- `brands`: manufacturer identity and market metadata.
- `models`: model name, body type, brand relationship, price range and primary image.
- `variants`: variant name, fuel type and transmission, linked to model and brand.
- `prices`: variant-level ex-showroom amount and currency/type metadata.
- `specifications`: structured technical specification values per variant.
- `features`: grouped feature data per variant.
- `colours`: model colours and the variants in which each colour is available.
- `media`: model-scoped primary and gallery image records.
- `sources`: source URLs and related catalogue record IDs.
- `legacy_* `: preserved source JSON documents for audit and future normalization.

## API data flow

React requests `GET /api/v1/cars/catalogue`. FastAPI joins `models` to
`brands`, `variants`, `prices` and `media`, then returns one card record
per available variant. The primary image URL on the model is preferred over
gallery images to prevent unrelated gallery assets appearing on cards.

When a visitor opens a car, React requests
`GET /api/v1/cars/catalogue/{model_id}/{variant_id}`. This read-only endpoint
returns the related model, variant, price, specifications, features, colours
and media for the detail view.

## Safety and customization

- The V2 catalogue endpoints perform read operations only.
- The importer uses deterministic IDs and insert/update upserts; it has no
  delete/drop path.
- Add a new card field in the catalogue aggregation projection and map it in
  `frontend/src/lib/api.js`.
- Add detail fields in the variant detail endpoint and render them in the
  detail drawer.
- Verify the original source data before treating any value as current market
  pricing or manufacturer-confirmed specifications.


## Official showroom verification fields

The `models` collection also uses:
- `showroom_status`: `available` or `unverified`; only `available` is returned by the public catalogue API.
- `showroom_source_url`: official Indian manufacturer lineup page used for the model check.
- `showroom_verified_at`: timestamp for the latest model-lineup verification.

The `media` collection can store `source_url` and `verified_at`; only records with source `manufacturer`, `official`, or `manufacturer_website` are eligible for customer-facing car photography.

- Variant-level `specifications_verified_at` and `features_verified_at` timestamps identify data manually checked against the exact manufacturer's current variant page or brochure. Until present, the detail UI labels the data as source-check pending.

The first verified trim sets cover MG Windsor EV (five trims) and Hyundai Creta (25 trim/powertrain combinations). Each verified variant has an official source URL and feature/specification data; MG Windsor variants also have verified ex-showroom prices. Creta variant prices remain provisional until published trim-level prices are added. Other variants remain marked `variant_verification_status=unverified` until their current manufacturer source is checked.
