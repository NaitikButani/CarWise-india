# Current showroom catalogue and media policy

## Purpose

CarWise V2 must show cars that are currently listed in an Indian manufacturer's official product range. An imported JSON status such as `on_sale` is historical source data, not proof of current availability.

## Verification rules

- A model is eligible for the customer-facing showroom catalogue only after its current listing is checked on the official Indian manufacturer website.
- Record the model ID, official manufacturer lineup or product URL, verification date, and status (`available`, `discontinued`, or `upcoming`).
- Recheck official lineups periodically. If a model disappears from the manufacturer's current range, mark it discontinued rather than deleting its historical record.
- Never use the legacy flat `cars` collection as a fallback for the V2 showroom.
- Do not present an upcoming model as currently available.

## Media rules

- Use official manufacturer-hosted exterior and interior media from the relevant model page or official press/media page.
- Store each image with model ID, category, image URL, title, source URL, source type, and verification date.
- Only `manufacturer`, `official`, or `manufacturer_website` media sources are eligible for customer-facing car photography.
- Wikimedia and old catalogue images may remain archived for provenance, but must not be shown as current model photography.
- If official media is unavailable, show a neutral placeholder. Never substitute a different car's photo.

## Official lineup sources to check

These are starting points for model-by-model verification, not a substitute for checking each model's product page:

- Maruti Suzuki: https://www.marutisuzuki.com/
- Tata EV: https://ev.tata.cars/
- Toyota India: https://www.toyotabharat.com/
- Hyundai India: https://www.hyundai.com/in/en/find-a-car
- Kia India: https://www.kia.com/in/home.html
- Honda Cars India: https://www.hondacarindia.com/
- Mahindra Auto: https://auto.mahindra.com/suv
- MG Motor India: https://www.mgmotor.co.in/
- Renault India: https://www.renault.co.in/all-renault-cars.html
- Škoda India: https://www.skoda-auto.co.in/models/range
- Volkswagen India: https://www.volkswagen.co.in/en/models.html
- Nissan India: https://www.nissan.in/vehicles/new/nissan-magnite.html
- BYD India: https://www.bydautoindia.com/car-dealer/electric-car-price
- Volvo Cars India: https://www.volvocars.com/in/cars/family-cars/
- VinFast India: https://www.vinfastauto.in/en/vf6

## Current implementation status

The API is locked to `carwise_india_v2`, excludes source records marked upcoming, and returns variant-level specifications/features for details and comparison. The UI uses full-screen detail/comparison workspaces and only displays explicitly verified official media. The imported source's 164 `on_sale` model labels still require a model-by-model current-lineup verification pass before the catalogue can be described as a fully current showroom list.


## First curated data wave

The manifest currently contains 78 model IDs from 15 manufacturer groups: Maruti Suzuki, Tata EV, Toyota, Hyundai, Kia, Honda, Mahindra, MG, Škoda, Renault, Volkswagen, Nissan, BYD, Volvo and VinFast. It also contains 23 official exterior/interior images for Toyota Glanza, Hyundai Creta, Kia Seltos, MG Windsor EV, Hyundai Venue, Kia Sonet, Nissan Magnite and Volvo XC60. Other verified models intentionally show an official-photo placeholder until their own manufacturer gallery has been checked and added.

Model lineup verification is separate from variant verification. The first verified variant wave covers five MG Windsor EV trims and 25 Hyundai Creta trim/powertrain combinations. Other imported variant names, specifications and features are labelled as pending manufacturer checks until a verified timestamp is written to the variant record. This prevents the UI from implying that older ADAS, sunroof or equipment data has been freshly confirmed.
