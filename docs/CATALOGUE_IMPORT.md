# CarWise India V2 — Catalogue Importer

## Purpose
This guide explains how to validate the original ZIP and, after reviewing the dry-run report, import it into the separate `carwise_india_v2` database.

## Libraries, algorithms, and data flow
- Python standard library: ZIP/JSON parsing, deterministic source hashing, and report generation.
- PyMongo: optional MongoDB connection and chunked `ReplaceOne(..., upsert=True)` writes.
- pytest: importer regression tests.
- Algorithm: parse every brand file, validate stable IDs and parent references, normalize records, and upsert by `_id`.
- Data flow: original ZIP -> validation/normalization -> dry-run JSON report -> explicit `--apply` -> V2 collections.

## 1. Install dependencies
From the `backend` directory:

```powershell
python -m pip install -r requirements.txt
```

## 2. Run the dry-run (no database writes)
Use the original `CarWise-india-phase1-upgrade.zip` path on your computer:

```powershell
python -m scripts.import_catalogue --source-zip "C:\path\to\CarWise-india-phase1-upgrade.zip"
```

Dry-run is the default. It reports source files, counts, warnings, and errors. A report with `"status": "valid"` is required before import.

## 3. Confirm local environment
The backend `.env` must contain `MONGODB_URI` and `MONGODB_DATABASE=carwise_india_v2`. Never paste the URI into chat or commit `.env`.

## 4. Import only after reviewing the report

```powershell
python -m scripts.import_catalogue --source-zip "C:\path\to\CarWise-india-phase1-upgrade.zip" --apply
```

The apply command refuses any database name other than `carwise_india_v2`, pings MongoDB, then performs deterministic upserts. MongoDB creates collections when the first documents are written. Reruns update matching IDs rather than duplicating them.

## Collection mapping
| Collection | Contents |
|---|---|
| `brands` | Brand identity and category/status metadata |
| `models` | Model identity, brand link, body type, status and related IDs |
| `variants` | Variant identity, model/brand links, fuel and transmission |
| `colours` | Paint metadata and compatible variant IDs |
| `specifications` | Grouped technical specifications per variant |
| `features` | Grouped safety, comfort and infotainment features per variant |
| `media` | Primary model image and gallery assets |
| `prices` | Ex-showroom INR price records with source and estimate semantics |
| `sources` | Deduplicated source URLs linked to catalogue records |
| `legacy_* ` | Original brand/model/variant/colour JSON retained for traceability |

## Safety guarantees
- Dry-run is the default and never connects to MongoDB.
- The importer contains no delete, drop, or collection/database deletion operation.
- It writes only to `carwise_india_v2`.
- The original database is not read or modified by this catalogue importer.
- Unknown values remain unknown; no missing specification or price is fabricated.
- Stable IDs make reruns idempotent. Records absent from a later ZIP are not deleted.

## Customization
Update `backend/app/services/catalogue_importer.py` to change mappings and `COLLECTION_NAMES` to add collections. Update tests whenever the schema changes. Keep `TARGET_DATABASE` restricted to the approved V2 database.
