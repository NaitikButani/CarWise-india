/*
 * PURPOSE: Deliver the complete CarWise India V2 discovery experience.
 * LIBRARIES: React hooks manage catalogue/UI state; Lucide React supplies interface icons.
 * ALGORITHMS: Client-side search, filters, sorting, pagination, saved-car persistence and
 * side-by-side comparison operate on normalized V2 API records. No legacy preview fallback is used.
 * DATA FLOW: FastAPI catalogue -> normalized cards -> discovery/detail/compare interfaces.
 * CUSTOMIZE: Add card fields in api.js and extend the detail/compare sections below.
 */
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownUp, ArrowLeft, ArrowRight, Bookmark, ChevronDown,
  Compass, Fuel, Gauge, Heart, Menu, Search, SlidersHorizontal, Sparkles,
  X, Zap, GitCompareArrows, CarFront, RotateCcw, IndianRupee, ShieldCheck
} from "lucide-react";
import { getCars, getCarDetails } from "./lib/api.js";

const money = value => value ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value)) : "Price unavailable";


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
      {car.image && !imageFailed ? <><img src={car.image} alt={car.brand + " " + car.model} loading="lazy" onError={() => setImageFailed(true)}/><span className={car.imageOfficial ? "car-image-source official" : "car-image-source reference"}>{car.imageOfficial ? "OFFICIAL PHOTO" : "REFERENCE IMAGE"}</span></> : <div className="car-image-placeholder"><CarFront size={34}/><span>PHOTO NOT AVAILABLE</span></div>}
      <span className="car-tag">{car.bodyType || car.tag || "Explore"}</span>
      <div className="car-image-actions">
        <button className={saved ? "icon-action active" : "icon-action"} type="button" onClick={() => onSave(car)} aria-label={saved ? "Remove saved car" : "Save car"}><Heart size={17} fill={saved ? "currentColor" : "none"}/></button>
        <button className={compared ? "icon-action active" : "icon-action"} type="button" onClick={() => onCompare(car)} aria-label={compared ? "Remove from compare" : "Add to compare"}><GitCompareArrows size={17}/></button>
      </div>
      <span className="image-index">{String(index + 1).padStart(2, "0")}</span>
    </div>
    <div className="car-card-body">
      <div className="car-title-line"><div><p className="eyebrow">{car.brand}</p><h3>{car.model}</h3></div><span className="car-price">{money(car.price)}<small>{car.priceVerified ? "verified variant price" : "source price · verify"}</small></span></div>
      <p className="variant-name">{car.variant || "Explore available variants"}</p><span className={car.variantVerified ? "variant-data-status verified" : "variant-data-status"}>{car.variantVerified ? "OFFICIAL VARIANT DATA" : "VARIANT CHECK PENDING"}</span>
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
  const [selectedVariantId, setSelectedVariantId] = useState(car?.variantId || "");
  const [activeImage, setActiveImage] = useState("");
  const [failedImages, setFailedImages] = useState([]);
  useEffect(() => {
    let cancelled = false;
    setDetails(null);
    setDetailsStatus("loading");
    setSelectedVariantId(car?.variantId || "");
    getCarDetails(car).then(value => { if (!cancelled) { setDetails(value); setDetailsStatus("loaded"); } })
      .catch(() => { if (!cancelled) setDetailsStatus("unavailable"); });
    return () => { cancelled = true; };
  }, [car]);
  if (!car) return null;
  const variants = details?.variants || [];
  const selected = variants.find(item => item.id === selectedVariantId) || details?.variant || {};
  const specs = selected.specifications || details?.specifications || {};
  const features = selected.features || details?.features || {};
  const price = selected.price ?? details?.price ?? car.price;
  const media = details?.media || [];
  const gallery = media.filter(item => item.url && !failedImages.includes(item.url));
  const orderedGallery = [...gallery].sort((left, right) => Number(right.official === true) - Number(left.official === true));
  const active = orderedGallery.find(item => item.url === activeImage) || orderedGallery[0];
  const official = orderedGallery.filter(item => item.official);
  const displayValue = value => value === true ? "Yes" : value === false || value === "None" ? "No" : value === null || value === undefined || value === "" ? "Not listed" : typeof value === "object" ? JSON.stringify(value) : String(value);
  return <div className="overlay detail-overlay" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <section className="detail-panel detail-fullscreen" role="dialog" aria-modal="true" aria-label={car.brand + " " + car.model + " details"}>
      <div className="detail-fullscreen-top"><div><span className="eyebrow">CARWISE INDIA / VEHICLE PROFILE</span><b>{car.brand}</b></div>
        <div className="detail-top-actions"><button className="secondary-action" onClick={() => onCompare(car)}><GitCompareArrows size={16}/>{compared ? "In comparison" : "Compare"}</button><button className="secondary-action" onClick={() => onSave(car)}><Heart size={16} fill={saved ? "currentColor" : "none"}/>{saved ? "Saved" : "Save"}</button><button className="close-button" onClick={onClose} aria-label="Close details"><X/></button></div>
      </div>
      <div className="detail-fullscreen-grid">
        <div className="detail-gallery-column">
          <div className="detail-gallery-main">{active ? <img src={active.url} alt={active.title || car.model} onError={()=>setFailedImages(current=>current.includes(active.url)?current:[...current,active.url])}/> : <div className="gallery-no-image"><CarFront size={42}/><b>Photo not available</b><span>No usable manufacturer or reference image is currently stored for this model.</span></div>}
            {active && <span className="gallery-image-label">{active.category} · {active.official ? "Official manufacturer media" : "Reference image — not verified as official"}</span>}
          </div>
          <div className="detail-gallery-thumbs">{orderedGallery.map((item,index)=><button key={item.url + index} className={(active?.url===item.url?"active ":"") + (item.category==="interior"?"interior-thumb":"")} onClick={()=>setActiveImage(item.url)}><img src={item.url} alt={item.title || item.category} onError={()=>setFailedImages(current=>current.includes(item.url)?current:[...current,item.url])}/><span>{item.category || "Photo"}</span></button>)}</div>
          <p className="detail-source-note"><ShieldCheck size={16}/>{official.length ? "Official manufacturer media is prioritized; reference images are labelled separately." : orderedGallery.length ? "Showing reference images only; these are not verified as official manufacturer photos." : "No usable photos are currently available for this model."}</p>
        </div>
        <div className="detail-info-column">
          <p className="eyebrow detail-brand">{car.brand} · {car.bodyType || "CAR"}</p><h1>{car.model}</h1>
          <p className="detail-variant">{selected.name || car.variant} · {selected.fuel_type || car.fuel || "Fuel not listed"} · {selected.transmission || car.transmission || "Transmission not listed"}</p>
          {variants.length > 0 && <label className="variant-picker"><span>SELECT VARIANT</span><select value={selectedVariantId} onChange={event=>setSelectedVariantId(event.target.value)}>{variants.map(item=><option key={item.id} value={item.id}>{item.name} · {item.fuel_type || "Fuel N/A"}</option>)}</select></label>}
          <div className="detail-price"><span>{selected.price_verified || details?.price_verified ? "Verified variant ex-showroom price" : "Source starting price · verify exact trim"}</span><strong>{money(price)}</strong><small>Confirm current price and dealer stock with the manufacturer.</small>{details?.showroom_source_url && <a className="official-source-link" href={details.showroom_source_url} target="_blank" rel="noreferrer">View official manufacturer listing ↗</a>}</div>
          <div className="detail-spec-grid"><div><Fuel/><small>Fuel</small><b>{selected.fuel_type || car.fuel || "Not listed"}</b></div><div><Zap/><small>Transmission</small><b>{selected.transmission || car.transmission || "Not listed"}</b></div><div><Gauge/><small>Mileage / range</small><b>{displayValue(specs.claimed_mileage_kmpl || specs.claimed_range_km || car.mileage)}</b></div><div><CarFront/><small>Body type</small><b>{car.bodyType || "Not listed"}</b></div></div>
          {detailsStatus==="loading" && <p className="detail-loading">Loading specifications…</p>}
          {detailsStatus==="unavailable" && <p className="detail-loading">Detailed specifications are unavailable.</p>}
          {Object.keys(specs).length>0 && <section className="detail-data-section"><h2>Technical specifications {selected.specifications_verified ? "· VERIFIED" : "· IMPORTED — VERIFY"}</h2><div className="detail-data-grid">{Object.entries(specs).filter(([,v])=>v!==null&&v!=="").map(([k,v])=><div key={k}><small>{k.replace(/_/g," ")}</small><b>{displayValue(v)}</b></div>)}</div></section>}
          {Object.keys(features).length>0 && <section className="detail-data-section"><h2>Variant features {selected.features_verified ? "· VERIFIED" : "· IMPORTED — VERIFY"}</h2>{Object.entries(features).map(([group,values])=><div className="feature-group" key={group}><h3>{group.replace(/_/g," ")}</h3>{Object.entries(values || {}).map(([key,value])=><div className="feature-line" key={key}><span>{key.replace(/_/g," ")}</span><b className={value===true?"feature-yes":value===false||value==="None"?"feature-no":""}>{displayValue(value)}</b></div>)}</div>)}</section>}
          {details?.colours?.length>0 && <section className="detail-data-section"><h2>Available colours</h2><div className="colour-list">{details.colours.map((colour,index)=><span key={index}><i style={{background:colour.hex || "#777"}}/>{colour.name || "Colour option"}</span>)}</div></section>}
          <EMICalculator price={price}/><div className="detail-note"><ShieldCheck size={18}/><p>Features vary by exact variant. “Not listed” means the source did not provide a value; it does not mean the feature is absent.</p></div>
        </div>
      </div>
    </section>
  </div>;
}

function flattenFeatureRows(features) {
  const result = {};
  Object.entries(features || {}).forEach(([group, values]) => {
    Object.entries(values || {}).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== "") result[group + "." + key] = value;
    });
  });
  return result;
}

function ComparePanel({ cars, onClose, onRemove }) {
  const [detailsById,setDetailsById] = useState({});
  const [loading,setLoading] = useState(false);
  useEffect(() => {
    let cancelled=false;
    setLoading(true);
    Promise.all((cars || []).map(async car => { try { return [car.id,await getCarDetails(car)]; } catch { return [car.id,null]; } }))
      .then(rows=>{if(!cancelled)setDetailsById(Object.fromEntries(rows));})
      .finally(()=>{if(!cancelled)setLoading(false);});
    return ()=>{cancelled=true;};
  },[(cars || []).map(car=>car.id).join("|")]);
  if (!cars) return null;
  const specs = car => detailsById[car.id]?.specifications || {};
  const features = car => detailsById[car.id]?.features || {};
  const metrics = [
    {label:"Ex-showroom price",key:"price",best:"min",get:c=>c.priceVerified?Number(c.price):NaN,show:c=>c.priceVerified?money(c.price):"Not verified"},
    {label:"Claimed efficiency",key:"mileage",best:"max",get:c=>Number(specs(c).claimed_mileage_kmpl),show:c=>specs(c).claimed_mileage_kmpl ? specs(c).claimed_mileage_kmpl+(String(c.fuel).toLowerCase().includes("cng")?" km/kg":" km/l"):"Not listed"},
    {label:"Claimed range (km)",key:"range",best:"max",get:c=>Number(specs(c).claimed_range_km),show:c=>specs(c).claimed_range_km ? specs(c).claimed_range_km+" km":"Not listed"},
    {label:"Power (bhp equivalent)",key:"power",best:"max",get:c=>Number(specs(c).power_bhp || (specs(c).power_ps ? specs(c).power_ps*0.98632 : NaN)),show:c=>specs(c).power_ps ? specs(c).power_ps+" PS" : specs(c).power_bhp ? specs(c).power_bhp+" bhp":"Not listed"},
    {label:"Torque (Nm)",key:"torque",best:"max",get:c=>Number(specs(c).torque_nm),show:c=>specs(c).torque_nm ? specs(c).torque_nm+" Nm":"Not listed"},
    {label:"Battery (kWh)",key:"battery",best:"max",get:c=>Number(specs(c).battery_kwh),show:c=>specs(c).battery_kwh ? specs(c).battery_kwh+" kWh":"Not listed"},
    {label:"Seating capacity",key:"seats",best:"max",get:c=>Number(specs(c).seating_capacity),show:c=>specs(c).seating_capacity ? specs(c).seating_capacity+" seats":"Not listed"},
    {label:"Boot space (litres)",key:"boot",best:"max",get:c=>Number(specs(c).boot_space_litres),show:c=>specs(c).boot_space_litres ? specs(c).boot_space_litres+" L":"Not listed"},
    {label:"Airbags",key:"airbags",best:"max",get:c=>Number(features(c).safety?.airbags),show:c=>features(c).safety?.airbags ? features(c).safety.airbags+" airbags":"Not listed"}
  ];
  const winners = row => {
    const values=cars.map(c=>({id:c.id,value:row.get(c)})).filter(x=>Number.isFinite(x.value)&&x.value>0);
    if(values.length<2)return [];
    const best=row.best==="min"?Math.min(...values.map(x=>x.value)):Math.max(...values.map(x=>x.value));
    return values.filter(x=>x.value===best).map(x=>x.id);
  };
  const featureKeys=[...new Set(cars.flatMap(c=>Object.keys(flattenFeatureRows(features(c)))))].sort();
  const label=value=>value===true?"Yes":value===false||value==="None"?"No":value===null||value===undefined||value===""?"Not listed":String(value);
  return <div className="overlay compare-overlay" role="presentation" onMouseDown={event=>event.target===event.currentTarget&&onClose()}>
    <section className="compare-panel compare-fullscreen" role="dialog" aria-modal="true" aria-label="Compare cars">
      <div className="compare-fullscreen-top"><div><span className="eyebrow">SIDE-BY-SIDE ANALYSIS</span><h2>Compare cars</h2><p>Imported values are shown with their verification status. Best available values are highlighted; check sources before buying.</p></div><button className="close-button" onClick={onClose} aria-label="Close comparison"><X/></button></div>
      {cars.length<2?<div className="compare-empty"><GitCompareArrows/><h3>Add one more car</h3><p>Select at least two cars to compare them.</p><button className="primary-action" onClick={onClose}>Browse catalogue</button></div>:
      <>{loading&&<p className="detail-loading">Loading full specifications…</p>}<div className="compare-table-wrap"><table className="compare-table compare-full-table"><thead><tr><th>Specification</th>{cars.map(car=><th key={car.id}>{car.image ? <img src={car.image} alt=""/> : <div className="compare-no-image">OFFICIAL PHOTO PENDING</div>}<b>{car.brand} {car.model}</b><small>{car.variant}</small><button onClick={()=>onRemove(car)}><X size={13}/> Remove</button></th>)}</tr></thead><tbody>
        <tr className="compare-section-row"><th colSpan={cars.length+1}>CORE INFORMATION</th></tr>
        {[["Fuel",c=>c.fuel||"Not listed"],["Transmission",c=>c.transmission||"Not listed"],["Body type",c=>c.bodyType||"Not listed"]].map(([name,get])=><tr key={name}><th>{name}</th>{cars.map(c=><td key={c.id}>{get(c)}</td>)}</tr>)}
        <tr className="compare-section-row"><th colSpan={cars.length+1}>PERFORMANCE & VALUE</th></tr>
        {metrics.map(row=>{const best=winners(row);return <tr key={row.key}><th>{row.label}</th>{cars.map(c=><td key={c.id} className={best.includes(c.id)?"compare-winner":""}>{row.show(c)}{best.includes(c.id)&&<span className="winner-label">BEST</span>}</td>)}</tr>;})}
        <tr className="compare-section-row"><th colSpan={cars.length+1}>FEATURE-BY-FEATURE</th></tr>
        {featureKeys.length ? featureKeys.map(key=><tr key={key}><th>{key.replace(/[._]/g," ")}</th>{cars.map(c=>{const value=flattenFeatureRows(features(c))[key];return <td key={c.id} className={value===true?"feature-cell-yes":value===false||value==="None"?"feature-cell-no":""}>{label(value)}</td>;})}</tr>) : <tr><td colSpan={cars.length+1}>No manufacturer-verified feature data is available for these selected variants yet.</td></tr>}
      </tbody></table></div></>}
      <p className="compare-disclaimer">BEST means lowest price or highest efficiency, range, power, torque, battery capacity, seating, boot space or airbag count among the cars with available values. Values from the original imported catalogue are provisional until checked against a current manufacturer source. Winner highlights use the displayed numeric values and should be treated as indicative when a value is unverified. “Not listed” is not treated as No.</p>
    </section>
  </div>;
}

function SavedPanel({ cars, onClose, onOpen, onRemove }) {
  return <div className="overlay" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <section className="saved-panel" role="dialog" aria-modal="true" aria-label="Saved cars">
      <div className="panel-top"><div><span className="eyebrow">YOUR SHORTLIST</span><h2>Saved cars <small>{cars.length}</small></h2></div><button className="close-button" onClick={onClose} aria-label="Close saved cars"><X/></button></div>
      {cars.length ? <div className="saved-list">{cars.map(car => <div className="saved-row" key={car.id}>{car.image ? <img src={car.image} alt=""/> : <div className="compare-no-image">OFFICIAL PHOTO PENDING</div>}<div><b>{car.brand} {car.model}</b><small>{car.variant}</small><strong>{money(car.price)}</strong></div><button onClick={() => onOpen(car)}>View</button><button className="remove-saved" onClick={() => onRemove(car)} aria-label="Remove saved car"><X size={16}/></button></div>)}</div> : <div className="compare-empty"><Bookmark size={30}/><h3>No saved cars yet</h3><p>Tap the heart on any car card to keep it in your shortlist.</p></div>}
    </section>
  </div>;
}

export default function App() {
  const [cars, setCars] = useState([]);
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
    getCars().then(data => { if (!cancelled) { setCars(data); setApiStatus(data.length ? "live" : "empty"); } })
      .catch(() => { if (!cancelled) setApiStatus("error"); });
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
      <div className="results-line"><span>{filteredCars.length.toLocaleString("en-IN")} VEHICLES TO EXPLORE</span><span className="data-status"><i className={apiStatus === "live" ? "status-live" : ""}/>{apiStatus === "loading" ? "CONNECTING" : apiStatus === "live" ? "V2 SOURCE CATALOGUE" : apiStatus === "error" ? "API CONNECTION ERROR" : "NO CARS FOUND"}</span></div>
      {visibleCars.length ? <div className="car-grid">{visibleCars.map((car, index) => <CarCard key={car.id} car={car} index={(page - 1) * pageSize + index} saved={savedIds.includes(car.id)} compared={compareIds.includes(car.id)} onSave={toggleSaved} onCompare={toggleCompare} onDetails={openDetails}/>)}</div> :
        <div className="empty-state"><Search size={25}/><h3>No cars found</h3><p>Try another search or change your filters.</p><button onClick={resetFilters}>Clear filters</button></div>}
      {pageCount > 1 && <div className="pagination"><button disabled={page === 1} onClick={() => {setPage(p => p - 1);document.getElementById("discover")?.scrollIntoView();}}><ArrowLeft size={15}/> Previous</button><span>PAGE {page} OF {pageCount}</span><button disabled={page === pageCount} onClick={() => {setPage(p => p + 1);document.getElementById("discover")?.scrollIntoView();}}>Next <ArrowRight size={15}/></button></div>}
      <p className="price-note">*Prices and source availability labels come from the imported catalogue and may be outdated. A model-level official showroom verification pass is still required; confirm current pricing, variant and availability with the manufacturer.</p>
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
