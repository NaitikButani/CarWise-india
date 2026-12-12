# Indian Car Finder & TCO Platform — Complete Technical Workflow

This document specifies the complete end-to-end architecture, tech stack, database schema, REST APIs, scoring/financial algorithms, and section-by-section frontend workflow for the **Indian Car Finder & 10-Year TCO Platform**.

> **Current Workspace Status:**
> - Specification saved in [`PROJECT_SPEC.md`](./PROJECT_SPEC.md)
> - Backend implemented in `backend/` with dedicated folders per section under `backend/app/sections/` and shared MongoDB + Pydantic models under `backend/app/shared/`
> - Frontend implemented in `frontend/` with dedicated folders per section under `frontend/src/sections/` and shared helpers under `frontend/src/shared/`

---

## 1. Tech Stack Overview

| Layer | Technology / Library | Purpose in This Project |
| :--- | :--- | :--- |
| **Frontend UI** | **React 18 + Vite** | Fast SPA build, component-driven UI, instant state updates for calculators |
| **Styling & Layout** | **Tailwind CSS** | Clean, ad-free, mobile-first responsive layout (cards, comparison tables, sliders) |
| **Charts / Visuals** | **Recharts** *(or SVG bars)* | Visualizing 10-year TCO cost breakdown & Petrol vs EV cumulative savings |
| **Routing / State** | **React Router** + React Context / Hooks | Multi-page navigation (Home, Details, Compare, TCO, Petrol vs EV) & shared compare tray (2–4 cars) |
| **Backend API** | **Python 3.11+ & FastAPI (`0.115.6`)** | High-speed REST API with automatic OpenAPI/Swagger docs (`/docs`) |
| **Validation** | **Pydantic v2 (`2.10.4`) & `pydantic-settings`** | Strict request/response validation for Indian INR values, priorities, and fuel inputs |
| **ASGI Server** | **Uvicorn (`0.34.0`)** | Runs the FastAPI backend locally and in production |
| **Database** | **MongoDB + PyMongo (`4.10.1`)** | Stores flexible car specification documents (Petrol, CNG, Diesel, EV variants) |
| **Config** | **`python-dotenv`** | Loads `MONGODB_URI`, `MONGODB_DB_NAME`, and `CORS_ORIGINS` from `.env` |

---

## 2. System Architecture & Data Flow

```mermaid
flowchart LR
    U["User Browser (Mobile / Desktop)"] --> FE["React + Tailwind Frontend (Vite)"]
    FE -->|HTTP / JSON| API["FastAPI Backend (Uvicorn)"]
    API --> REC["scoring.py (Priority Match Engine)"]
    API --> TCO["tco.py (10-Yr TCO & EMI Engine)"]
    API --> EV["ev_compare.py (Petrol vs EV Engine)"]
    API --> DB["db.py (PyMongo Client)"]
    DB <--> MONGO[("MongoDB: indian_car_finder.cars")]
```

---

## 3. Database Layer (MongoDB)

- **Database Name:** `indian_car_finder`
- **Primary Collection:** `cars`
- **Connection Module:** `backend/app/shared/db.py` using `pymongo.MongoClient(MONGODB_URI)` (with automatic in-memory fallback if MongoDB is offline during UI testing)
- **Seeding Strategy:** `backend/app/shared/seed_data.py` checks `cars.count_documents({})` on startup; if empty, inserts 18 curated Indian cars primarily under ₹15 lakh (Hatchbacks, Sedans, Compact SUVs, SUVs, MPVs across Petrol, Diesel, CNG, and EV).

### Document Schema (`cars` collection — matches `Car` in `backend/app/shared/models.py`)
```json
{
  "id": "tata-nexon-petrol",
  "brand": "Tata",
  "model": "Nexon",
  "variant": "Smart+ / Pure",
  "body_type": "Compact SUV",
  "fuel_type": "Petrol",
  "seating": 5,
  "ex_showroom_inr": 899000,
  "on_road_estimate_inr": 1035000,
  "annual_insurance_inr": 24000,
  "annual_maintenance_inr": 9500,
  "resale_10yr_percent": 32.0,
  "specs": {
    "engine": "1.2L Revotron Turbo Petrol",
    "power_bhp": 118.2,
    "torque_nm": 170.0,
    "transmission": "6-Speed Manual / AMT",
    "mileage_display": "17.4 km/l",
    "mileage_numeric": 17.4,
    "efficiency_unit": "km/l",
    "battery_kwh": null,
    "boot_space_litres": 382,
    "ground_clearance_mm": 208,
    "airbags": 6,
    "ncap_rating": 5.0,
    "ncap_body": "Global NCAP / Bharat NCAP"
  },
  "scores": {
    "safety": 9.6,
    "features": 8.2,
    "space": 8.0,
    "reliability": 7.6
  },
  "features_list": ["6 Airbags", "ESP", "10.25-inch Touchscreen", "LED Headlamps"],
  "pros": ["5-star crash safety", "High 208 mm ground clearance"],
  "cons": ["3-cylinder engine refinement at high RPM", "Service experience varies by city"],
  "image_url": "...",
  "summary": "..."
}
```

---

## 4. Section-by-Section Workflow (Stack + API + Algorithm + UI)

### Section 1: Home Page (Search Form & Priority Ranking)
- **Purpose:** Capture user constraints and personal priorities with zero clutter/ads.
- **Frontend Stack & UI:**
  - Controlled React form state with Tailwind CSS cards.
  - **Budget Selector:** Quick chips (`₹6L`, `₹8L`, `₹10L`, `₹12L`, `₹15L` default, `₹20L`) + custom slider.
  - **Filters:** `fuel_type` (`Any`, `Petrol`, `Diesel`, `CNG`, `EV`, `Hybrid`), `body_type` (`Any`, `Hatchback`, `Sedan`, `Compact SUV`, `SUV`, `MPV`), `min_seating` (`Any`, `5`, `7`).
  - **Priority Ranking Widget:** 6 factors (`price`, `mileage`, `safety`, `features`, `space`, `reliability`) where the user either drags/orders ranks (`1` to `6`) or adjusts sliders (`1` to `10`).
  - **Daily Running Input:** Slider (`10–150 km/day`, default `35 km/day`) used to compute 10-year TCO alongside recommendations.
  - **Action:** Clicking **“Find Best Cars”** triggers `POST /api/recommend`.
- **API Endpoint:** `POST /api/recommend`
  - **Request Model:** `RecommendationRequest` (`max_budget_inr`, `fuel_type`, `body_type`, `min_seating`, `priorities`, `priority_order`, `daily_running_km`)
  - **Response Model:** `RecommendationResponse` (`total_matching_pool`, top 5 `RecommendedCar` objects)

---

### Section 2: Recommendation Results (Top 5 + Match % + Reason)
- **Purpose:** Show the best 5 cars tailored to the user's budget and priorities, and let them pick 2–4 cars to compare.
- **Algorithm (`backend/app/sections/home_recommendations/algorithm.py`):**
  1. **Hard Filter & Soft Fallback:**
     - Query MongoDB for cars matching `ex_showroom_inr <= max_budget_inr` (or `on_road_estimate_inr` option), plus `fuel_type`, `body_type`, and `seating >= min_seating`.
     - If strict filtering yields `< 5` cars, relax budget by `+15%` (or relax non-essential filters) and flag the pool count so the user still receives useful alternatives.
  2. **6-Dimension Normalization (`0.0` to `10.0` per car):**
     - **Price Score:** Cars well below `max_budget_inr` score higher:
       $$\text{PriceScore} = \text{clamp}\left(10 \times \left(1 - \frac{\text{ex\_showroom} - \text{min\_pool\_price}}{\max(\text{max\_budget} - \text{min\_pool\_price}, 1)}\right), 1.0, 10.0\right)$$
     - **Mileage Score:**
       - For ICE/CNG: normalize `mileage_numeric` (`km/l` or `km/kg`) against the category range (`12` to `34`).
       - For EV: convert running efficiency to equivalent cost-efficiency score (`9.2–10.0`) so EVs fairly reflect low running cost.
     - **Safety, Features, Space, Reliability:** Taken directly from `car.scores` (`0–10`), where `reliability` reflects long-term mechanical track record, spare-part availability, and service network consistency in India.
  3. **Priority Weighting:**
     - If `priority_order` (ranked list of 6 keys) is supplied, assign weights `[10, 8, 6, 5, 3, 2]`; otherwise use `PriorityWeights` (`1–10` per key).
     - Compute weighted average:
       $$\text{Match\%} = \text{round}\left(10 \times \frac{\sum_{k \in 6\text{ keys}} w_k \cdot s_k}{\sum_{k \in 6\text{ keys}} w_k}, 1\right)$$
  4. **Dynamic Reason Generator:**
     - Identify the user's top 2 highest-weighted priorities where the car scored $\ge 7.5/10$ (or highest contributing factors).
     - Generate a crisp 1-line explanation (e.g., *"93.4% match: Excels in your top priorities — Safety (5★ NCAP) and Reliability (9.2/10), comfortably within ₹10L."*).
  5. **Sort & Return Top 5:** Sort descending by `match_percentage`, attach `tco_10yr_net_inr` from `backend/app/sections/tco_calculator/algorithm.py`, and return the top 5.
- **Frontend UI & Actions:**
  - Displays Top 5 cards with Match % badge, Ex-showroom & On-road price, Reliability score, 10-yr net TCO, and recommendation reason.
  - Each card has a **“Compare”** checkbox (enforces `2 to 4` cars) + **“View Details”** button.
  - Sticky bottom comparison tray appears once $\ge 2$ cars are selected.

---

### Section 3: Side-by-Side Comparison (2–4 Cars)
- **Purpose:** Let users objectively compare 2–4 shortlisted cars with visual winners and 10-year ownership cost.
- **API Endpoint:** `POST /api/compare`
  - **Request Model:** `CompareRequest` (`car_ids` [2–4 IDs], `daily_running_km`)
  - **Response Model:** `CompareResponse` (`cars`, `tco_by_id`, `best_highlights`)
- **Best-Value Highlighting Algorithm:**
  - Server computes `best_highlights` map across the selected cars:
    - **Lowest Ex-Showroom & On-Road Price:** `min(...)`
    - **Best Mileage / Range:** `max(mileage_numeric)` (or lowest running cost/km)
    - **Highest Power:** `max(power_bhp)`
    - **Best Safety:** `max(ncap_rating, scores.safety)`
    - **Best Features:** `max(scores.features)`
    - **Best Reliability:** `max(scores.reliability)`
    - **Lowest 10-Year Net TCO:** `min(final_net_cost_10yr_inr)`
  - Frontend highlights winning cells in green with a subtle badge (e.g., `Best Value` / `Lowest 10-Yr Cost`).

---

### Section 4: Car Details Page
- **Purpose:** Full transparency on specs, pricing, reliability, and trade-offs for a single car.
- **API Endpoint:** `GET /api/cars/{car_id}` (also `GET /api/cars` for browsing/filtering all cars)
  - **Response Model:** `Car`
- **Frontend Stack & UI:**
  - **Price Breakdown Panel:** Shows Ex-showroom price + estimated RTO/Registration + 1st-year Insurance = Estimated On-Road Price.
  - **Reliability & Safety Scorecard:** Visual rating bars for Reliability, Safety (NCAP stars + Airbags), Space, and Features.
  - **Full Specifications Grid:** Engine/Motor, Power (bhp), Torque (Nm), Transmission, Mileage/Range, Battery (for EVs), Boot Space (L), Ground Clearance (mm).
  - **Features List + Pros & Cons:** Clean two-column Pros vs Cons block.
  - **Quick Action:** “Calculate 10-Year TCO for This Car” button (pre-fills Section 5) and “Add to Compare”.

---

### Section 5: 10-Year Total Cost of Ownership (TCO) Calculator
- **Purpose:** Reveal the *true* 10-year financial cost beyond sticker price.
- **API Endpoint:** `POST /api/tco`
  - **Request Model:** `TCORequest` (can pass `car_id` to auto-load defaults, or custom values for price, fuel type, down payment %, interest rate %, tenure years, daily km, fuel/electricity prices)
  - **Response Model:** `TCOBreakdown`
- **Exact Financial Algorithm (`backend/app/sections/tco_calculator/algorithm.py`):**
  1. **Down Payment & Loan Principal:**
     $$\text{DownPayment} = \text{OnRoadPrice} \times \frac{\text{down\_payment\_percent}}{100}$$
     $$\text{Principal } (P) = \text{OnRoadPrice} - \text{DownPayment}$$
  2. **Monthly EMI & Total Loan Interest:**
     - Monthly rate $r = \frac{\text{loan\_interest\_rate}}{12 \times 100}$, months $n = \text{loan\_tenure\_years} \times 12$.
     - If $r = 0$ or $P = 0$: $\text{EMI} = P / n$; else:
       $$\text{EMI} = P \cdot \frac{r(1+r)^n}{(1+r)^n - 1}$$
     - $\text{TotalLoanInterest} = (\text{EMI} \times n) - P$
  3. **10-Year Energy Cost (Fuel or Electricity):**
     - $\text{TotalKm10Yr} = \text{daily\_running\_km} \times 365 \times 10$
     - **Petrol / Diesel / CNG:**
       $$\text{Cost}_{10\text{yr}} = \frac{\text{TotalKm10Yr}}{\text{mileage\_numeric}} \times \text{fuel\_price\_inr}$$
     - **EV:**
       $$\text{Cost}_{10\text{yr}} = \frac{\text{TotalKm10Yr}}{\text{mileage\_numeric (range)}} \times \text{battery\_kwh} \times \text{electricity\_rate\_inr}$$
  4. **10-Year Insurance & Maintenance:**
     - $\text{Insurance}_{10\text{yr}} = \text{annual\_insurance\_inr} \times 10$ *(accounting for standard NCB/IDV curve or flat annualized baseline)*
     - $\text{Maintenance}_{10\text{yr}} = \text{annual\_maintenance\_inr} \times 10$ *(EVs naturally have ~40–50% lower scheduled maintenance)*
  5. **10-Year Resale Value & Net Cost:**
     $$\text{ResaleValue} = \text{ExShowroomPrice} \times \frac{\text{resale\_10yr\_percent}}{100}$$
     $$\text{GrossOutflow} = \text{OnRoadPrice} + \text{TotalLoanInterest} + \text{EnergyCost}_{10\text{yr}} + \text{Insurance}_{10\text{yr}} + \text{Maintenance}_{10\text{yr}}$$
     $$\text{FinalNetCost}_{10\text{yr}} = \text{GrossOutflow} - \text{ResaleValue}$$
     $$\text{CostPerKm} = \frac{\text{FinalNetCost}_{10\text{yr}}}{\text{TotalKm10Yr}}$$
- **Frontend UI:** Interactive sliders for down payment, loan rate, tenure, and daily km; stacked breakdown chart + itemized summary table.

---

### Section 6: Petrol vs EV Running Cost Comparison
- **Purpose:** Help Indian buyers decide whether paying extra upfront for an EV pays off for their daily commute.
- **API Endpoint:** `POST /api/petrol-vs-ev`
  - **Request Model:** `PetrolVsEVRequest` (`daily_running_km`, optional `petrol_car_id` / `ev_car_id`, mileage/range, battery kWh, petrol price, electricity rate, on-road prices)
  - **Response Model:** `PetrolVsEVResponse`
- **Exact Calculation Algorithm (`backend/app/sections/petrol_vs_ev/algorithm.py`):**
  1. **Per-km Running Cost:**
     - $\text{PetrolPerKm} = \frac{\text{petrol\_price\_inr}}{\text{petrol\_mileage\_kmpl}}$
     - $\text{EVPerKm} = \frac{\text{ev\_battery\_kwh} \times \text{electricity\_rate\_inr}}{\text{ev\_range\_km}}$
  2. **Time-Period Costs:**
     - **Monthly:** $\text{daily\_running\_km} \times 30 \times \text{PerKmCost}$
     - **Yearly:** $\text{daily\_running\_km} \times 365 \times \text{PerKmCost}$
     - **10-Year:** $\text{Yearly} \times 10$
  3. **10-Year Savings & Breakeven:**
     - $\text{TenYearRunningSavings} = \text{Petrol10YrFuelCost} - \text{EV10YrElectricityCost}$
     - $\text{UpfrontPriceDiff} = \text{ev\_on\_road\_inr} - \text{petrol\_on\_road\_inr}$
     - $\text{Net10YrSavings} = \text{TenYearRunningSavings} - \text{UpfrontPriceDiff}$
     - $\text{BreakevenYears} = \frac{\text{UpfrontPriceDiff}}{\text{PetrolYearlyCost} - \text{EVYearlyCost}}$ *(computed if upfront diff $> 0$ and annual running savings $> 0$)*
- **Frontend UI:** Daily km slider (with presets like `20 km`, `40 km`, `70 km/day`), side-by-side Petrol vs EV cards, monthly/yearly/10-year comparison chart, and a clear **“EV pays for itself in X.X years”** callout.

---

## 5. Complete API Summary

| Method | Endpoint | Purpose | Request Schema | Response Schema |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Service & MongoDB connection check | — | `{ status, db_connected, car_count }` |
| `GET` | `/api/cars` | List/filter catalog (under ₹15L focus) | Query params (`max_budget`, `fuel_type`, `body_type`, `seating`) | `list[Car]` |
| `GET` | `/api/cars/{car_id}` | Single car full specifications & pros/cons | Path param `car_id` | `Car` |
| `POST` | `/api/recommend` | Top 5 personalized matches + reason + TCO | `RecommendationRequest` | `RecommendationResponse` |
| `POST` | `/api/compare` | Compare 2–4 cars + best-value highlights | `CompareRequest` | `CompareResponse` |
| `POST` | `/api/tco` | 10-year Total Cost of Ownership breakdown | `TCORequest` | `TCOBreakdown` |
| `POST` | `/api/petrol-vs-ev` | Petrol vs EV running cost & breakeven | `PetrolVsEVRequest` | `PetrolVsEVResponse` |

---

## 6. Section-Based Folder Structure & Execution Workflow

```text
cars website/
├── PROJECT_SPEC.md                          # Functional requirements summary
├── WORKFLOW.md                              # Complete technical workflow & blueprint
├── backend/
│   ├── requirements.txt                     # FastAPI, Uvicorn, PyMongo, Pydantic
│   ├── .env.example                         # MONGODB_URI, MONGODB_DB_NAME, CORS_ORIGINS
│   └── app/
│       ├── main.py                          # FastAPI entrypoint mounting all section routers
│       ├── shared/
│       │   ├── config.py                    # .env settings loader
│       │   ├── db.py                        # MongoDB client + auto-seeder + offline fallback
│       │   ├── models.py                    # Pydantic request/response & Car models
│       │   └── seed_data.py                 # 18 Indian cars under ₹15L
│       └── sections/
│           ├── home_recommendations/        # Section 1 & 2: Search + Match % scoring
│           │   ├── algorithm.py
│           │   └── router.py
│           ├── car_comparison/              # Section 3: 2-4 car comparison + highlights
│           │   ├── algorithm.py
│           │   └── router.py
│           ├── car_details/                 # Section 4: Catalog & single car details
│           │   └── router.py
│           ├── tco_calculator/              # Section 5: 10-year TCO & EMI math
│           │   ├── algorithm.py
│           │   └── router.py
│           └── petrol_vs_ev/                # Section 6: Petrol vs EV savings & breakeven
│               ├── algorithm.py
│               └── router.py
└── frontend/
    ├── package.json                         # React 18, Vite, Tailwind CSS, React Router, Lucide
    ├── vite.config.js                       # Proxies /api -> http://127.0.0.1:8000
    └── src/
        ├── App.jsx                          # Top-level routes connecting all 6 sections
        ├── shared/
        │   ├── api.js                       # HTTP client calling FastAPI endpoints
        │   ├── format.js                    # Indian Rupee (₹ / Lakh) formatting helpers
        │   ├── CompareContext.jsx           # Shared 2-4 car selection state
        │   └── Navbar.jsx                   # Responsive navigation bar
        └── sections/
            ├── 01_home_search/              # Search form + PriorityRanker
            ├── 02_recommendation_results/   # Top 5 car cards + Match % + reason
            ├── 03_side_by_side_comparison/  # Compare table + CompareTray
            ├── 04_car_details/              # Full specs, on-road price, reliability, pros/cons
            ├── 05_tco_calculator/           # Interactive 10-year TCO calculator
            └── 06_petrol_vs_ev/             # Daily running km Petrol vs EV calculator
```

### Local Run Workflow
1. **Prerequisites:** Install **Python 3.11+**, **Node.js (v24 already installed)**, and **MongoDB** (local Community Server or MongoDB Atlas URI).
2. **Backend Setup:**
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   copy .env.example .env
   uvicorn app.main:app --reload --port 8000
   ```
3. **Frontend Setup:**
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
4. **Verify:** Open `http://localhost:5173` for the React UI and `http://localhost:8000/docs` for the interactive FastAPI Swagger documentation.
