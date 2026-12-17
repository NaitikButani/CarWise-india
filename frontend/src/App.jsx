/*
 * PURPOSE: Main CarWise India discovery experience and catalogue interaction layer.
 * LIBRARIES: React hooks manage state; Lucide React supplies consistent lightweight icons.
 * ALGORITHMS:
 * - Search: case-insensitive substring matching against brand, model and body type.
 * - Fuel filter: exact category match.
 * - Sort: numeric comparison by price.
 * - useMemo: recalculates the visible catalogue only when data or controls change.
 * - API-first loading: live records replace preview records; a failed request leaves preview usable.
 * EXTENSION: Car detail, comparison and persistent favourites will become dedicated modules.
 */
import { useEffect, useMemo, useState } from "react";
import { ArrowDownUp, ArrowRight, Bookmark, CarFront, Check, ChevronDown, Compass, Fuel, Gauge, Menu, Search, SlidersHorizontal, Sparkles, Zap, X } from "lucide-react";
import { previewCars } from "./data/cars.js";
import { getCars } from "./lib/api.js";

const money = value => new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(Number(value)||0);

function BrandMark(){return <a className="brand-mark" href="#top" aria-label="CarWise India home"><span className="brand-symbol"><CarFront size={21}/></span><span>carwise<span className="brand-dot">.</span><small>INDIA</small></span></a>}

function Header(){
 const [menuOpen,setMenuOpen]=useState(false);
 return <header className="topbar"><div className="topbar-inner"><BrandMark/>
  <nav className={menuOpen?"nav-links nav-open":"nav-links"}>
   <a className="active" href="#discover" onClick={()=>setMenuOpen(false)}>Discover</a><a href="#discover" onClick={()=>setMenuOpen(false)}>Compare</a><a href="#discover" onClick={()=>setMenuOpen(false)}>Car guides</a><a href="#about" onClick={()=>setMenuOpen(false)}>About</a>
  </nav>
  <div className="topbar-actions"><button className="saved-button" type="button" aria-label="Saved cars"><Bookmark size={17}/><span>Saved</span></button><button className="menu-button" type="button" onClick={()=>setMenuOpen(!menuOpen)} aria-label="Toggle navigation">{menuOpen?<X size={21}/>:<Menu size={21}/>}</button></div>
 </div></header>
}

function CarCard({car,index}){
 const [saved,setSaved]=useState(false);
 return <article className="car-card" style={{"--card-index":index}}>
  <div className="car-image-wrap"><img src={car.image} alt={car.brand+" "+car.model} loading="lazy"/><span className="car-tag">{car.tag||car.bodyType||"Explore"}</span><button className={saved?"save-car is-saved":"save-car"} type="button" onClick={()=>setSaved(!saved)} aria-label={saved?"Remove saved car":"Save car"}>{saved?<Check size={17}/>:<Bookmark size={17}/>}</button><span className="image-index">0{index+1}</span></div>
  <div className="car-card-body"><div className="car-title-line"><div><p className="eyebrow">{car.brand}</p><h3>{car.model}</h3></div><span className="car-price">{money(car.price)}<small>ex-showroom*</small></span></div>
   <p className="variant-name">{car.variant||"Explore available variants"}</p><div className="car-specs"><span><Fuel size={14}/>{car.fuel||"—"}</span><span><Gauge size={14}/>{car.mileage||"—"}</span><span><Zap size={14}/>{car.transmission||"—"}</span></div>
   <button className="card-link" type="button" onClick={()=>window.alert(car.brand+" "+car.model+" detail pages are part of the next development milestone.")}>Explore car <ArrowRight size={16}/></button>
  </div>
 </article>
}

export default function App(){
 const [cars,setCars]=useState(previewCars),[query,setQuery]=useState(""),[fuel,setFuel]=useState("All"),[sort,setSort]=useState("featured"),[apiStatus,setApiStatus]=useState("preview");
 useEffect(()=>{
  let cancelled=false;
  getCars().then(data=>{if(!cancelled&&Array.isArray(data)&&data.length){setCars(data);setApiStatus("live")}}).catch(()=>{if(!cancelled)setApiStatus("preview")});
  return ()=>{cancelled=true};
 },[]);
 const visibleCars=useMemo(()=>{
  const term=query.trim().toLowerCase();
  const result=cars.filter(car=>{
   const matchesText=!term||[car.brand,car.model,car.bodyType].some(value=>String(value||"").toLowerCase().includes(term));
   const matchesFuel=fuel==="All"||String(car.fuel||"").toLowerCase()===fuel.toLowerCase();
   return matchesText&&matchesFuel;
  });
  if(sort==="low-high")result.sort((a,b)=>(Number(a.price)||0)-(Number(b.price)||0));
  if(sort==="high-low")result.sort((a,b)=>(Number(b.price)||0)-(Number(a.price)||0));
  return result;
 },[cars,query,fuel,sort]);
 return <div id="top" className="app-shell"><Header/><main>
  <section className="hero"><div className="hero-content"><div className="hero-kicker"><span/> THE INDIAN CAR FINDER <span className="kicker-line"/></div><h1>Find the car<br/>that <em>moves</em> you<span className="lime-dot">.</span></h1><p className="hero-copy">Less scrolling. More driving. Discover the right car for your life, your roads and your kind of adventure.</p><a className="hero-cta" href="#discover">Explore the collection <ArrowRight size={17}/></a><div className="hero-footnote"><span className="hero-footnote-line"/> MADE FOR INDIA. BUILT AROUND YOU.</div></div>
   <div className="hero-visual"><div className="hero-image-frame"><img src="https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1800&q=90" alt="Premium car on an open road"/><div className="hero-image-shade"/><div className="hero-image-caption"><span>01 / THE DRIVE</span><span>YOUR NEXT CHAPTER STARTS HERE</span></div></div><div className="hero-stamp"><Compass size={22}/><span>DRIVE<br/>YOUR WAY</span></div></div><div className="hero-scroll">SCROLL TO DISCOVER <span/></div>
  </section>
  <section className="trust-strip"><div><strong>01</strong><span>Explore smarter</span></div><div><strong>02</strong><span>Compare clearly</span></div><div><strong>03</strong><span>Choose confidently</span></div><p><Sparkles size={15}/> YOUR JOURNEY, WELL INFORMED.</p></section>
  <section id="discover" className="catalogue-section"><div className="section-heading"><div><p className="eyebrow section-eyebrow">THE COLLECTION <span>— 2026</span></p><h2>Find your <em>four wheels.</em></h2></div><p className="section-intro">A considered collection of cars for every road ahead. Start with what matters to you.</p></div>
   <div className="catalogue-toolbar"><label className="search-box"><Search size={18}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search make, model or category..."/><kbd>⌘ K</kbd></label><div className="filter-controls"><label className="select-wrap"><SlidersHorizontal size={16}/><select value={fuel} onChange={event=>setFuel(event.target.value)} aria-label="Filter by fuel"><option>All</option><option>Petrol</option><option>Diesel</option><option>Electric</option><option>CNG</option></select><ChevronDown size={14}/></label><label className="select-wrap"><ArrowDownUp size={16}/><select value={sort} onChange={event=>setSort(event.target.value)} aria-label="Sort cars"><option value="featured">Featured</option><option value="low-high">Price: low to high</option><option value="high-low">Price: high to low</option></select><ChevronDown size={14}/></label></div></div>
   <div className="results-line"><span>{visibleCars.length} VEHICLES TO EXPLORE</span><span className="data-status"><i className={apiStatus==="live"?"status-live":""}/>{apiStatus==="live"?"LIVE CATALOGUE":"PREVIEW CATALOGUE"}</span></div>
   {visibleCars.length?<div className="car-grid">{visibleCars.map((car,index)=><CarCard key={car.id||car._id||car.brand+car.model} car={car} index={index}/>)}</div>:<div className="empty-state"><Search size={25}/><h3>No cars found</h3><p>Try another search or change the fuel filter.</p><button type="button" onClick={()=>{setQuery("");setFuel("All")}}>Clear filters</button></div>}
   <p className="price-note">*Preview catalogue prices are illustrative ex-showroom values. Confirm current prices, variants and availability with the manufacturer or dealer.</p>
  </section>
  <section id="about" className="closing-banner"><div><p className="eyebrow">THE CARWISE PROMISE</p><h2>Good choices.<br/><em>Great journeys.</em></h2></div><p>We’re building a clearer way to discover cars in India — with useful details, honest comparisons and tools that put you in the driver’s seat.</p><span className="closing-arrow"><ArrowRight size={26}/></span></section>
 </main><footer className="footer"><BrandMark/><span>© 2026 CARWISE INDIA</span><span>MADE FOR THE ROAD AHEAD.</span></footer></div>
}
