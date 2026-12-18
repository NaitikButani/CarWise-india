# CarWise catalogue data completion workflow

## Why this exists

The V2 catalogue contains more imported variants than the curated, manufacturer-verified variant manifest. Missing values must be researched and attached to the exact model/variant rather than guessed or copied from a different trim.

## Step 1 — create a live coverage report

From the `backend/` directory:

```powershell
python -m scripts.audit_catalogue_data
```

The script is read-only. It checks the `carwise_india_v2` database and writes:

`backend/reports/catalogue_data_audit.json`

The report lists each variant, its missing technical fields and feature groups, whether a price exists, and its current verification status. It does not update MongoDB.

## Step 2 — research missing data

Research each exact Indian-market variant against its current manufacturer product page, brochure, configurator or official press release. Use reputable secondary sources only when the manufacturer does not publish a value, and label the source accordingly.

Variant-specific values must not be copied across trims unless the source confirms that the equipment/specification is shared. Record a source URL and verification date for each researched record.

## Step 3 — review and import in batches

Add reviewed records to `backend/data/official_showroom_catalogue.json` under `variants` and `media`. Keep the importer dry-run as the default. Back up the V2 database before running the refresh script with `--apply`.

## Data integrity rules

- Never invent a specification to make a detail page look complete.
- Distinguish a confirmed absence (for example, no sunroof on a trim) from an unknown value.
- Keep provisional/secondary-source data labelled as such; do not mark it manufacturer-verified.
- Preserve existing records and only fill missing values unless a source confirms a correction.
- Use current Indian-market specifications and identify the model year when it matters.
