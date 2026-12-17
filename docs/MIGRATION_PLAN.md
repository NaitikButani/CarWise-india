# CarWise India V2 — Database Migration Plan

## Purpose
This document plans a safe migration from the original CarWise India catalogue and MongoDB repository into the new V2 database. It is a migration specification, not an executed migration. No Atlas database has been inspected or changed by this document.

## Libraries, algorithms, and data flow
- The old application uses Python, Pydantic, and PyMongo. Its catalogue source is JSON under `data/india_car_brands.json` and `data/cars_<brand_id>.json`.
- The V2 API currently uses FastAPI and PyMongo and reads from a configurable database/collection.
- Migration will use a Python script with PyMongo and standard-library JSON handling. It will validate, transform, and bulk-upsert by stable source IDs; it will not delete source documents.
- Data flow: old JSON and (after separate approval) old Atlas collections -> read-only inventory/backup -> legacy archive collections -> normalized V2 collections -> count and sample verification -> V2 API read path.

## Inspection findings from the uploaded original project ZIP
The source JSON snapshot contains:
- 50 registered brands in `data/india_car_brands.json`.
- 50 brand-specific JSON files.
- 169 models.
- 413 variants.
- 604 model colours.
- Each model may contain a gallery; the original source includes gallery data for 166 of the 169 models.
- Variants contain fuel type, transmission, ex-showroom price, nested specifications, nested feature groups, and a source URL.
- Colours carry stable colour IDs and a list of compatible variant IDs.

These are source snapshot counts, not a live count of the user's Atlas collections. Some fields are unknown or blank; migration must preserve unknown values as null/empty and must not invent specifications, prices, safety scores, or availability.

## Existing MongoDB collection inventory inferred from old backend code
The old repository accesses these collections:
- `cars`
- `car_live_prices`
- `price_history`
- `price_review_queue`
- `price_unmatched`
- `price_update_runs`
- `fuel_prices`
- `car_showroom_images`
- `settings`

The actual Atlas database name, cluster, collection existence, and live document counts have not yet been verified. Confirm them through a read-only inventory before any copy.

## Target database layout
Use the same Atlas cluster only after confirming it is the intended cluster, but use a separate database named `carwise_india_v2`.

### Legacy archive collections
Preserve original source documents without lossy normalization:
- `legacy_brands`
- `legacy_models`
- `legacy_variants`
- `legacy_colours`
- `legacy_cars`
- `legacy_car_live_prices`
- `legacy_price_history`
- `legacy_price_review_queue`
- `legacy_price_unmatched`
- `legacy_price_update_runs`
- `legacy_fuel_prices`
- `legacy_car_showroom_images`
- `legacy_settings`

For imported source JSON, include metadata such as `_migration.source_file`, `_migration.source_id`, `_migration.imported_at`, and `_migration.source_version`. Keep the original nested model/variant/colour structures available in legacy records as well as their decomposed archive documents. Do not copy secrets from settings documents; inspect and allowlist non-secret settings only.

### New V2 collections
- `brands`: one document per make/brand, stable `brand_id`.
- `models`: one document per model, stable `model_id`, references `brand_id`.
- `variants`: one document per trim/powertrain/transmission, stable `variant_id`, references `brand_id` and `model_id`.
- `colours`: one document per paint option, stable `colour_id`, references `model_id` and compatible `variant_ids`.
- `specifications`: optional one-to-one or one-to-many technical specification records keyed by `variant_id`; retain grouped source fields.
- `features`: optional normalized feature records keyed by `variant_id` and feature group.
- `media`: model/gallery image records, preserving source URL, category, title, provenance, and verification status.
- `prices`: sourced price records keyed by `variant_id`, with currency, ex-showroom amount, market/city where known, effective date, source URL, and estimate flag.
- `sources`: source/provenance records and last-checked metadata.
- Operational V2 collections such as `price_history`, `fuel_prices`, and `settings` are created only when their V2 features are implemented and their data semantics are agreed.

## Mapping rules
1. Brand: map source brand `id`, `name`, `slug`, `category`, `status`, and `parent_group` to `brands`.
2. Model: map model `id` to `model_id`; retain `name`, `body_type`, status, price bounds, image URL, gallery and source metadata. Add the parent `brand_id`.
3. Variant: map `variant_id` to `variant_id`; preserve exact `variant_name`, fuel, transmission, ex-showroom price, nested `specs`, nested `features`, and `source_url`. Add parent `brand_id` and `model_id`.
4. Colour: map `colour_id` to `colour_id`; preserve name, hex, finish, dual-tone data, extra cost and compatible variant IDs. Add parent `model_id`.
5. Unknown values remain null/empty. Never turn missing values into zero, a guessed rating, or an invented price.
6. Preserve source availability/status values. Do not promote upcoming/reported products to confirmed/on-sale without authoritative evidence.
7. Do not treat old on-road estimates or maintenance/insurance numbers as official prices. Preserve them in legacy data; publish them in V2 only with explicit source and estimate semantics.

## Migration phases and safety gates
1. **Read-only Atlas inventory:** user configures credentials locally; inspect cluster identity, current database name, collection names, counts, indexes, and sample document shapes. Never paste credentials into chat or commit `.env`.
2. **Backup:** create a restorable Atlas backup or `mongodump` of the exact source database and record the backup timestamp/location. Do not proceed without a verified backup.
3. **Dry run:** parse all JSON files; validate stable IDs, parent references, duplicates, missing fields, and counts. Produce a report only; do not write to MongoDB.
4. **Create archive:** write legacy collections into the new V2 database with idempotent upserts. Keep original source database untouched.
5. **Normalize:** write V2 brands/models/variants/colours/media and optional spec/feature documents using stable IDs and unique indexes.
6. **Verify:** compare expected and inserted counts; verify parent references and random samples; report duplicates and rejected rows. Require zero unexplained count differences.
7. **Switch API:** update only the V2 backend environment to use `MONGODB_DATABASE=carwise_india_v2`; keep V2 read-only until the catalogue passes verification.
8. **Retire nothing:** no old collection/database deletion is part of this migration. Any later cleanup requires a separate explicit approval.

## Important code-level hazard
The old backend's `sync_brand_json_cars` path performs a `delete_many` against its `cars` collection for IDs absent from its local source list. Do not reuse that startup seeder against the old database or run it against V2. The V2 importer must be insert/upsert-only and must never drop collections or delete absent records.

## Customization
Collection names and target database name may be changed before implementation, but must be finalized in one migration config file. The importer should expose dry-run/write modes, source/target database names, and batch size as explicit settings. Destructive flags must not exist in the normal import command.

## Current blockers before a real Atlas migration
- No Atlas URI or cluster identity has been configured in the V2 local environment.
- The old live database's actual collection inventory and counts are unknown.
- No database backup has been verified.
- The old ZIP provides the source JSON snapshot, but it does not prove that the current Atlas database contains exactly the same records.

Until these checks are complete, only local JSON validation and migration-script preparation are safe.
