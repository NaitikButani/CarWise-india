/*
 * PURPOSE: Deliver the complete CarWise India V2 discovery experience.
 * LIBRARIES: React hooks manage catalogue/UI state; Lucide React supplies interface icons.
 * ALGORITHMS: Client-side search, filters, sorting, pagination, saved-car persistence and
 * side-by-side comparison operate on normalized API records. API failures retain preview data.
 * DATA FLOW: FastAPI catalogue -> normalized cards -> discovery/detail/compare interfaces.
 * CUSTOMIZE: Add card fields in api.js and extend the detail/compare sections below.
 */
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownUp, ArrowLeft, ArrowRight, Bookmark, Check, ChevronDown, CircleHelp,
  Compass, Fuel, Gauge, Heart, Menu, Search, SlidersHorizontal, Sparkles,
  X, Zap, GitCompareArrows, CarFront, RotateCcw, IndianRupee, ShieldCheck,
  Settings2, Share2, LayoutGrid, ListFilter
} from "lucide-react";
import { previewCars } from "./data/cars.js";
import { getCars, getCarDetails } from "./lib/api.js";

const money = value => value ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value)) : "Price unavailable";
const compactMoney = value => value ? new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(Number(value)) : "—";
const imageFallback = "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1200&q=80";

function BrandMark() {
  return <a className="brand-mark" href="#top" aria-label="CarWise India home"><span className="brand-symbol"><CarFront size={21}/></span><span>carwise<span className="brand-dot">.</span><small>INDIA</small></span></a>;
}

function Header({ savedCount, compareCount, onSaved, onCompare }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return <header className="topbar"><div className="topbar-inner"><BrandMark/>
    <nav className={menuOpen ? "nav-links nav-open" : "nav-links"}>
      <a className="active" href="#discover" onClick={() => setMenuOpen(false)}>Discover</a>
      <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
      <a href="#about" onClick={() => setMenuOpen(false)}>About</a>
    </nav>
    <div className="topbar-actions">
      <button className="saved-button" type="button" onClick={onCompare}><GitCompareArrows size={16}/><span>Compare</span>{compareCount > 0 && <b>{compareCount}</b>}</button>
      <button className="saved-button" type="button" onClick={onSaved}><Bookmark size={16}/><span>Saved</span>{savedCount > 0 && <b>{savedCount}</b>}</button>
      <button className="menu-button" type="button" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle navigation">{menuOpen ? <X size={21}/> : <Menu size={21}/>}</button>
    </div>
  </div></header>;
}

function CarCard({ car, index, saved, compared, onSave, onCompare, onDetails }) {
  const [imageFailed, setImageFailed] = useState(false);
  return <article className="car-card" style={{ "--card-index": index }}>
    <div className="car-image-wrap">
      <img src={!imageFailed && car.image ? car.image : imageFallback} alt={car.brand + " " + car.model} loading="lazy" onError={() => setImageFailed(true)}/>
      <span className="car-tag">{car.bodyType || car.tag || "Explore"}</span>
      <div className="car-image-actions">
        <button className={saved ? "icon-action active" : "icon-action"} type="button" onClick={() => onSave(car)} aria-label={saved ? "Remove saved car" : "Save car"}><Heart size={17} fill={saved ? "currentColor" : "none"}/></button>
        <button className={compared ? "icon-action active" : "icon-action"} type="button" onClick={() => onCompare(car)} aria-label={compared ? "Remove from compare" : "Add to compare"}><GitCompareArrows size={17}/></button>
      </div>
      <span className="image-index">{String(index + 1).padStart(2, "0")}</span>
    </div>
    <div className="car-card-body">
      <div className="car-title-line"><div><p className="eyebrow">{car.brand}</p><h3>{car.model}</h3></div><span className="car-price">{money(car.price)}<small>ex-showroom*</small></span></div>
      <p className="variant-name">{car.variant || "Explore available variants"}</p>
      <div className="car-specs"><span><Fuel size={14}/>{car.fuel || "—"}</span><span><Gauge size={14}/>{car.mileage || "—"}</span><span><Zap size={14}/>{car.transmission || "—"}</span></div>
      <button className="card-link" type="button" onClick={() => onDetails(car)}>Explore car <ArrowRight size={16}/></button>
    </div>
  </article>;
}

function EMICalculator({ price }) {
  const [downPayment, setDownPayment] = useState(20);
  const [interest, setInterest] = useState(9);
  const [tenure, setTenure] = useState(60);
  const principal = Math.max(0, Number(price || 0) * (1 - downPayment / 100));
  const monthlyRate = interest / 1200;
  const emi = principal === 0 ? 0 : monthlyRate === 0 ? principal / tenure :
    principal * monthlyRate * Math.pow(1 + monthlyRate, tenure) /
    (Math.pow(1 + monthlyRate, tenure) - 1);
  return <section className="emi-section">
    <div className="emi-heading"><div><span className="eyebrow">PLAN YOUR PURCHASE</span><h3>Monthly EMI estimate</h3></div><IndianRupee size={19}/></div>
    <div className="emi-result"><small>ESTIMATED MONTHLY PAYMENT</small><strong>{money(Math.round(emi))}</strong><span>Loan amount: {money(Math.round(principal))}</span></div>
    <label className="emi-control"><span>Down payment <b>{downPayment}%</b></span><input type="range" min="10" max="60" step="5" value={downPayment} onChange={event => setDownPayment(Number(event.target.value))}/></label>
    <label className="emi-control"><span>Interest rate <b>{interest.toFixed(1)}% p.a.</b></span><input type="range" min="6" max="16" step=".5" value={interest} onChange={event => setInterest(Number(event.target.value))}/></label>
    <label className="emi-control"><span>Loan tenure <b>{tenure / 12} years</b></span><input type="range" min="12" max="84" step="12" value={tenure} onChange={event => setTenure(Number(event.target.value))}/></label>
    <p className="emi-disclaimer">Illustrative estimate only. Actual EMI depends on lender terms, fees, credit profile and on-road price.</p>
  </section>;
}

function DetailPanel({ car, onClose, onSave, saved, onCompare, compared }) {
  const [details, setDetails] = useState(null);
  const [detailsStatus, setDetailsStatus] = useState("loading");
  useEffect(() => {
    let cancelled = false;
    setDetails(null);
    setDetailsStatus("loading");
    getCarDetails(car).then(value => { if (!cancelled) { setDetails(value); setDetailsStatus("loaded"); } })
      .catch(() => { if (!cancelled) setDetailsStatus("unavailable"); });
    return () => { cancelled = true; };
  }, [car]);
  if (!car) return null;
  return <div className="overlay" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <section className="detail-panel" role="dialog" aria-modal="true" aria-label={car.brand + " " + car.model + " details"}>
      <div className="panel-top"><span className="eyebrow">CAR OVERVIEW / INDIA</span><button className="close-button" onClick={onClose} aria-label="Close details"><X/></button></div>
      <div className="detail-image"><img src={car.image || imageFallback} alt={car.brand + " " + car.model}/><span>{car.bodyType || "CAR"} · {car.fuel || "FUEL TYPE NOT LISTED"}</span></div>
      <p className="eyebrow detail-brand">{car.brand}</p><h2>{car.model}</h2><p className="detail-variant">{car.variant}</p>
      <div className="detail-price"><span>Starting listed price</span><strong>{money(car.price)}</strong><small>Ex-showroom estimate from imported catalogue. Verify with the brand/dealer.</small></div>
      <EMICalculator price={car.price}/>
      <div className="detail-spec-grid">
        <div><Fuel/><small>Fuel</small><b>{car.fuel || "Not listed"}</b></div>
        <div><Zap/><small>Transmission</small><b>{car.transmission || "Not listed"}</b></div>
        <div><Gauge/><small>Mileage / range</small><b>{car.mileage || "Not listed"}</b></div>
        <div><CarFront/><small>Body type</small><b>{car.bodyType || "Not listed"}</b></div>
      </div>
      {detailsStatus === "loading" && <p className="detail-loading">Loading detailed specifications…</p>}
      {detailsStatus === "unavailable" && <p className="detail-loading">Additional specifications are not available for this preview record.</p>}
      {details && Object.keys(details.specifications || {}).length > 0 && <section className="detail-data-section"><h3>Technical specifications</h3><div className="detail-data-grid">{Object.entries(details.specifications).map(([key, value]) => <div key={key}><small>{key.replace(/_/g, " ")}</small><b>{typeof value === "object" ? JSON.stringify(value) : String(value)}</b></div>)}</div></section>}
      {details && Object.keys(details.features || {}).length > 0 && <section className="detail-data-section"><h3>Features</h3>{Object.entries(details.features).map(([group, values]) => <div className="feature-group" key={group}><b>{group.replace(/_/g, " ")}</b><p>{Array.isArray(values) ? values.join(" · ") : typeof values === "object" ? Object.entries(values).map(([key, value]) => `${key}: ${value}`).join(" · ") : String(values)}</p></div>)}</section>}
      {details?.colours?.length > 0 && <section className="detail-data-section"><h3>Available colours</h3><div className="colour-list">{details.colours.map((colour, index) => <span key={index}><i style={{background: colour.hex || "#777"}}/>{colour.name || "Colour option"}</span>)}</div></section>}
      <div className="detail-note"><ShieldCheck size={18}/><p>CarWise displays catalogue information for discovery. Prices, specifications and availability can change by city, variant and date.</p></div>
      <div className="detail-actions"><button className="primary-action" onClick={() => onCompare(car)}><GitCompareArrows size={17}/>{compared ? "In comparison" : "Add to compare"}</button><button className="secondary-action" onClick={() => onSave(car)}><Heart size={17} fill={saved ? "currentColor" : "none"}/>{saved ? "Saved" : "Save car"}</button></div>
    </section>
  </div>;
}

function ComparePanel({ cars, onClose, onRemove }) {
  if (!cars) return null;
  const rows = [
    ["Brand", car => car.brand], ["Model", car => car.model], ["Variant", car => car.variant],
    ["Price", car => money(car.price)], ["Body type", car => car.bodyType || "—"],
    ["Fuel", car => car.fuel || "—"], ["Transmission", car => car.transmission || "—"],
    ["Mileage / range", car => car.mileage || "—"]
  ];
  return <div className="overlay" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <section className="compare-panel" role="dialog" aria-modal="true" aria-label="Compare cars">
      <div className="panel-top"><div><span className="eyebrow">MAKE AN INFORMED CHOICE</span><h2>Compare cars</h2></div><button className="close-button" onClick={onClose} aria-label="Close comparison"><X/></button></div>
      {cars.length < 2 ? <div className="compare-empty"><GitCompareArrows size={30}/><h3>Add one more car</h3><p>Select at least two cars from the catalogue to compare them side by side.</p><button className="primary-action" onClick={onClose}>Browse catalogue</button></div> :
      <div className="compare-table-wrap"><table className="compare-table"><thead><tr><th>Specification</th>{cars.map(car => <th key={car.id}><img src={car.image || imageFallback} alt=""/><b>{car.brand} {car.model}</b><button onClick={() => onRemove(car)}><X size={13}/> Remove</button></th>)}</tr></thead><tbody>{rows.map(([label, getter]) => <tr key={label}><th>{label}</th>{cars.map(car => <td key={car.id}>{getter(car)}</td>)}</tr>)}</tbody></table></div>}
      <p className="compare-disclaimer">Only information available in the current catalogue is shown. Missing specifications are not assumed.</p>
    </section>
  </div>;
}

function SavedPanel({ cars, onClose, onOpen, onRemove }) {
  return <div className="overlay" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <section className="saved-panel" role="dialog" aria-modal="true" aria-label="Saved cars">
      <div className="panel-top"><div><span className="eyebrow">YOUR SHORTLIST</span><h2>Saved cars <small>{cars.length}</small></h2></div><button className="close-button" onClick={onClose} aria-label="Close saved cars"><X/></button></div>
      {cars.length ? <div className="saved-list">{cars.map(car => <div className="saved-row" key={car.id}><img src={car.image || imageFallback} alt=""/><div><b>{car.brand} {car.model}</b><small>{car.variant}</small><strong>{money(car.price)}</strong></div><button onClick={() => onOpen(car)}>View</button><button className="remove-saved" onClick={() => onRemove(car)} aria-label="Remove saved car"><X size={16}/></button></div>)}</div> : <div className="compare-empty"><Bookmark size={30}/><h3>No saved cars yet</h3><p>Tap the heart on any car card to keep it in your shortlist.</p></div>}
    </section>
  </div>;
}

export default function App() {
  const [cars, setCars] = useState(previewCars);
  const [query, setQuery] = useState("");
  const [fuel, setFuel] = useState("All");
  const [body, setBody] = useState("All");
  const [brandFilter, setBrandFilter] = useState("All");
  const [sort, setSort] = useState("featured");
  const [maxPrice, setMaxPrice] = useState("Any");
  const [apiStatus, setApiStatus] = useState("loading");
  const [savedIds, setSavedIds] = useState(() => { try { return JSON.parse(localStorage.getItem("carwise:saved") || "[]"); } catch { return []; } });
  const [compareIds, setCompareIds] = useState([]);
  const [activeCar, setActiveCar] = useState(null);
  const [panel, setPanel] = useState("");
  const [mobileFilters, setMobileFilters] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 12;

  useEffect(() => {
    let cancelled = false;
    getCars().then(data => { if (!cancelled) { setCars(data.length ? data : previewCars); setApiStatus(data.length ? "live" : "preview"); } })
      .catch(() => { if (!cancelled) setApiStatus("preview"); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => { localStorage.setItem("carwise:saved", JSON.stringify(savedIds)); }, [savedIds]);

  const bodyTypes = useMemo(() => ["All", ...new Set(cars.map(car => car.bodyType).filter(Boolean).sort())], [cars]);
  const brandNames = useMemo(() => ["All", ...new Set(cars.map(car => car.brand).filter(Boolean).sort())], [cars]);
  const savedCars = useMemo(() => cars.filter(car => savedIds.includes(car.id)), [cars, savedIds]);
  const compareCars = useMemo(() => compareIds.map(id => cars.find(car => car.id === id)).filter(Boolean), [cars, compareIds]);
  const filteredCars = useMemo(() => {
    const term = query.trim().toLowerCase();
    const result = cars.filter(car => {
      const textMatch = !term || [car.brand, car.model, car.variant, car.bodyType, car.fuel].some(value => String(value || "").toLowerCase().includes(term));
      const fuelMatch = fuel === "All" || String(car.fuel || "").toLowerCase() === fuel.toLowerCase();
      const bodyMatch = body === "All" || String(car.bodyType || "").toLowerCase() === body.toLowerCase();
      const brandMatch = brandFilter === "All" || car.brand === brandFilter;
      const priceMatch = maxPrice === "Any" || (Number(car.price) > 0 && Number(car.price) <= Number(maxPrice));
      return textMatch && fuelMatch && bodyMatch && brandMatch && priceMatch;
    });
    if (sort === "low-high") result.sort((a, b) => (Number(a.price) || Infinity) - (Number(b.price) || Infinity));
    if (sort === "high-low") result.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    if (sort === "name") result.sort((a, b) => (a.brand + a.model).localeCompare(b.brand + b.model));
    return result;
  }, [cars, query, fuel, body, maxPrice, sort]);

  const pageCount = Math.max(1, Math.ceil(filteredCars.length / pageSize));
  const visibleCars = filteredCars.slice((page - 1) * pageSize, page * pageSize);
  const resetFilters = () => { setQuery(""); setFuel("All"); setBody("All"); setBrandFilter("All"); setMaxPrice("Any"); setSort("featured"); setPage(1); };
  const toggleSaved = car => setSavedIds(ids => ids.includes(car.id) ? ids.filter(id => id !== car.id) : [...ids, car.id]);
  const toggleCompare = car => setCompareIds(ids => ids.includes(car.id) ? ids.filter(id => id !== car.id) : ids.length >= 3 ? ids : [...ids, car.id]);
  const openDetails = car => { setActiveCar(car); setPanel("detail"); };
  const closePanels = () => { setPanel(""); setActiveCar(null); };

  return <div id="top" className="app-shell">
    <Header savedCount={savedIds.length} compareCount={compareIds.length} onSaved={() => setPanel("saved")} onCompare={() => setPanel("compare")}/>
    <main>
      <section className="hero"><div className="hero-content"><div className="hero-kicker"><span/> THE INDIAN CAR FINDER <span className="kicker-line"/></div>
        <h1>Find the car<br/>that <em>moves</em> you<span className="lime-dot">.</span></h1>
        <p className="hero-copy">Less scrolling. More driving. Discover the right car for your life, your roads and your kind of adventure.</p>
        <a className="hero-cta" href="#discover">Explore {cars.length.toLocaleString("en-IN")} catalogue entries <ArrowRight size={17}/></a>
        <div className="hero-footnote"><span className="hero-footnote-line"/> MADE FOR INDIA. BUILT AROUND YOU.</div>
      </div><div className="hero-visual"><div className="hero-image-frame"><img src="https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1800&q=90" alt="Sports car on an open road"/><div className="hero-image-shade"/><div className="hero-image-caption"><span>01 / THE DRIVE</span><span>YOUR NEXT CHAPTER STARTS HERE</span></div></div><div className="hero-stamp"><Compass size={22}/><span>DRIVE<br/>YOUR WAY</span></div></div>
      <div className="hero-scroll">SCROLL TO DISCOVER <span/></div>
    </section>

    <section className="trust-strip"><div><strong>01</strong><span>Explore smarter</span></div><div><strong>02</strong><span>Compare clearly</span></div><div><strong>03</strong><span>Choose confidently</span></div><p><Sparkles size={15}/> YOUR JOURNEY, WELL INFORMED.</p></section>

    <section id="discover" className="catalogue-section">
      <div className="section-heading"><div><p className="eyebrow section-eyebrow">THE COLLECTION <span>— INDIA</span></p><h2>Find your <em>four wheels.</em></h2></div><p className="section-intro">A considered collection of cars for every road ahead. Explore by brand, budget, body style or fuel.</p></div>
      <div className="catalogue-toolbar">
        <label className="search-box"><Search size={18}/><input value={query} onChange={event => {setQuery(event.target.value);setPage(1);}} placeholder="Search brand, model, variant or category..."/>{query && <button className="clear-search" onClick={() => setQuery("")} aria-label="Clear search"><X size={15}/></button>}<kbd>SEARCH</kbd></label>
        <div className="filter-controls">
          <label className="select-wrap"><Fuel size={15}/><select value={fuel} onChange={event => {setFuel(event.target.value);setPage(1);}} aria-label="Filter by fuel"><option>All</option><option>Petrol</option><option>Diesel</option><option>Electric</option><option>CNG</option><option>Hybrid</option></select><ChevronDown size={14}/></label>
          <label className="select-wrap"><ArrowDownUp size={15}/><select value={sort} onChange={event => setSort(event.target.value)} aria-label="Sort cars"><option value="featured">Featured</option><option value="low-high">Price: low to high</option><option value="high-low">Price: high to low</option><option value="name">Name: A to Z</option></select><ChevronDown size={14}/></label>
          <button className={mobileFilters ? "filter-toggle active" : "filter-toggle"} onClick={() => setMobileFilters(!mobileFilters)}><SlidersHorizontal size={16}/> Filters</button>
        </div>
      </div>
      {mobileFilters && <div className="advanced-filters">
        <label>Brand<select value={brandFilter} onChange={event => {setBrandFilter(event.target.value);setPage(1);}}>{brandNames.map(name => <option key={name}>{name}</option>)}</select></label>
        <label>Body style<select value={body} onChange={event => {setBody(event.target.value);setPage(1);}}>{bodyTypes.map(type => <option key={type}>{type}</option>)}</select></label>
        <label>Maximum ex-showroom price<select value={maxPrice} onChange={event => {setMaxPrice(event.target.value);setPage(1);}}><option value="Any">Any budget</option><option value="500000">Up to ₹5 lakh</option><option value="1000000">Up to ₹10 lakh</option><option value="1500000">Up to ₹15 lakh</option><option value="2500000">Up to ₹25 lakh</option><option value="5000000">Up to ₹50 lakh</option></select></label>
        <button className="reset-button" onClick={resetFilters}><RotateCcw size={14}/> Reset all</button>
      </div>}
      <div className="results-line"><span>{filteredCars.length.toLocaleString("en-IN")} VEHICLES TO EXPLORE</span><span className="data-status"><i className={apiStatus === "live" ? "status-live" : ""}/>{apiStatus === "loading" ? "CONNECTING" : apiStatus === "live" ? "LIVE CATALOGUE" : "PREVIEW CATALOGUE"}</span></div>
      {visibleCars.length ? <div className="car-grid">{visibleCars.map((car, index) => <CarCard key={car.id} car={car} index={(page - 1) * pageSize + index} saved={savedIds.includes(car.id)} compared={compareIds.includes(car.id)} onSave={toggleSaved} onCompare={toggleCompare} onDetails={openDetails}/>)}</div> :
        <div className="empty-state"><Search size={25}/><h3>No cars found</h3><p>Try another search or change your filters.</p><button onClick={resetFilters}>Clear filters</button></div>}
      {pageCount > 1 && <div className="pagination"><button disabled={page === 1} onClick={() => {setPage(p => p - 1);document.getElementById("discover")?.scrollIntoView();}}><ArrowLeft size={15}/> Previous</button><span>PAGE {page} OF {pageCount}</span><button disabled={page === pageCount} onClick={() => {setPage(p => p + 1);document.getElementById("discover")?.scrollIntoView();}}>Next <ArrowRight size={15}/></button></div>}
      <p className="price-note">*Catalogue prices are imported ex-showroom values where supplied. They may be outdated or vary by city and variant. Confirm current pricing and availability with the manufacturer or dealer.</p>
    </section>

    <section id="how-it-works" className="how-section"><div><p className="eyebrow section-eyebrow">A CLEARER WAY TO CHOOSE</p><h2>From shortlist<br/>to <em>test drive.</em></h2></div><div className="how-steps"><article><span>01</span><Search/><h3>Discover</h3><p>Search the Indian catalogue and narrow cars by budget, body style and fuel.</p></article><article><span>02</span><GitCompareArrows/><h3>Compare</h3><p>Keep up to three cars side by side and review the information available.</p></article><article><span>03</span><Heart/><h3>Shortlist</h3><p>Save the cars you like and return to your shortlist whenever you need.</p></article></div></section>

    <section id="about" className="closing-banner"><div><p className="eyebrow">THE CARWISE PROMISE</p><h2>Good choices.<br/><em>Great journeys.</em></h2></div><p>We’re building a clearer way to discover cars in India — with useful details, honest comparisons and tools that put you in the driver’s seat.</p><span className="closing-arrow"><ArrowRight size={26}/></span></section>
    <div className="footer"><BrandMark/><span>© 2026 CARWISE INDIA</span><span>MADE FOR THE ROAD AHEAD.</span></div>
  </main>
  {panel === "detail" && <DetailPanel car={activeCar} onClose={closePanels} onSave={toggleSaved} saved={activeCar && savedIds.includes(activeCar.id)} onCompare={toggleCompare} compared={activeCar && compareIds.includes(activeCar.id)}/>}
  {panel === "compare" && <ComparePanel cars={compareCars} onClose={closePanels} onRemove={car => setCompareIds(ids => ids.filter(id => id !== car.id))}/>}
  {panel === "saved" && <SavedPanel cars={savedCars} onClose={closePanels} onOpen={car => openDetails(car)} onRemove={toggleSaved}/>}
</div>;
}
