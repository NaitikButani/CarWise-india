# Indian Car Finder & TCO Platform — Project Specification

## Main Goal
A clean, mobile-friendly, spam-free, **sporty-styled** website (with **Dark & Light/White theme toggle**) that helps Indian users find the best car for their budget (primarily focusing on cars under ₹15 lakh) and needs, powered by personalized priority scoring, reliability ratings, 10-year Total Cost of Ownership (TCO), and Petrol vs EV running cost comparisons.

---

## Updated Vision & Data Sources (Noted)

### External Car Data & Photo APIs
- **CarsXE API** & **Auto.dev API** for structured car catalog data, technical specifications, and vehicle photos (blended with Indian-specific ₹ pricing/TCO data in MongoDB where needed).

### Auth (Deferred)
- **Login Page**: Planned for a later phase (skip for now).

### Redesigned Sporty UI & Theme
- **Theme**: Sporty automotive aesthetic with **Dark Mode & White (Light) Mode toggle**.
- **Top Navigation Bar**:
  - Live **Search Bar**
  - **Buy Car**
  - **Filters** (Budget, Fuel, Body Type, Seating)
  - **Compare** (2–4 cars)
  - Quick links to **10-Year TCO** & **Petrol vs EV**
- **Landing Showcase (Below Navbar)**:
  - **New Car Models** showcase
  - **Upcoming Cars** showcase
  - **Random / Personalized Recommendations**

---

## Core Pages & Features

### 1. Home & Search / Priority Ranking
- Simple search form: Budget, Fuel type, Body type, Seating
- Priority ranking: Price, Mileage, Safety, Features, Space, Reliability
- “Find Best Cars” action

### 2. Recommendation Results
- Top 5 recommended cars with Match percentage and short recommendation reason
- Option to select and compare cars

### 3. Side-by-Side Comparison
- Compare 2–4 cars (Price, Mileage, Engine, Safety, Features, Reliability Score)
- Highlight better values
- 10-year ownership cost of each compared car

### 4. Car Details Page
- Full specifications & Features list
- Price (Ex-showroom + On-road estimate)
- Reliability rating & Pros & Cons

### 5. Total Cost of Ownership Calculator (10 Years)
- Loan interest, Fuel / Electricity cost, Insurance, Maintenance, Resale value after 10 years, Final net cost over 10 years

### 6. Petrol vs EV Running Cost Comparison
- Monthly & yearly fuel vs electricity cost
- 10-year savings with EV based on user's daily running (km/day)
