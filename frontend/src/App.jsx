/**
 * ROOT APPLICATION ROUTER (SPORTY DARK & WHITE THEME)
 * Connects every dedicated section folder cleanly:
 * - `/`             -> Showcase (New & Upcoming Models) + Full Filterable Indian Car Catalog
 * - `/buy`          -> Section 7: Full Car Catalog with Spec & Colour Filters
 * - `/compare`      -> Section 3: Side-by-Side Comparison (2-4 cars)
 * - `/cars/:carId`  -> Section 4: Car Details Page + Variant Switcher + Available Colours
 * - `/tco`          -> Section 5: 10-Year TCO & Loan EMI Calculator
 * - `/petrol-vs-ev` -> Section 6: Petrol vs EV Running Cost Comparison
 */

import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { CityProvider } from './shared/CityContext';
import { CompareProvider } from './shared/CompareContext';
import DisclaimerFooter from './shared/DisclaimerFooter';
import { ThemeProvider } from './shared/ThemeContext';
import Navbar from './shared/Navbar';
import { api } from './shared/api';

import HomeShowcase from './sections/01_home_search/HomeShowcase';
import CompareSection from './sections/03_side_by_side_comparison/CompareSection';
import CompareTray from './sections/03_side_by_side_comparison/CompareTray';
import CarDetailsSection from './sections/04_car_details/CarDetailsSection';
import TCOCalculatorSection from './sections/05_tco_calculator/TCOCalculatorSection';
import PetrolVsEVSection from './sections/06_petrol_vs_ev/PetrolVsEVSection';
import BuyCarsSection from './sections/07_buy_cars/BuyCarsSection';
import AdminSection from './sections/09_admin/AdminSection';

function HomeCatalogPage() {
  const [showcase, setShowcase] = useState(null);
  const [syncing, setSyncing] = useState(false);

  const loadShowcase = () => {
    api
      .getShowcase()
      .then((data) => setShowcase(data))
      .catch(() => { });
  };

  const handleSyncPhotos = async () => {
    setSyncing(true);
    try {
      await api.syncPhotos(false);
      loadShowcase();
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    loadShowcase();
  }, []);

  return (
    <div className="space-y-8">
      <HomeShowcase
        showcase={showcase}
        onSyncPhotos={handleSyncPhotos}
        syncing={syncing}
      />
      <BuyCarsSection />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <CityProvider>
        <CompareProvider>
          <BrowserRouter>
            <div className="flex min-h-screen flex-col bg-zinc-50 pb-14 text-zinc-900 transition-colors duration-200 dark:bg-zinc-950 dark:text-zinc-100">
              <Navbar />
              <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:py-8">
                <Routes>
                  <Route path="/" element={<HomeCatalogPage />} />
                  <Route path="/buy" element={<BuyCarsSection />} />
                  <Route path="/compare" element={<CompareSection />} />
                  <Route path="/cars/:carId" element={<CarDetailsSection />} />
                  <Route path="/tco" element={<TCOCalculatorSection />} />
                  <Route path="/petrol-vs-ev" element={<PetrolVsEVSection />} />
                  <Route path="/admin" element={<AdminSection />} />
                </Routes>
              </main>
              <DisclaimerFooter />
              <CompareTray />
            </div>
          </BrowserRouter>
        </CompareProvider>
      </CityProvider>
    </ThemeProvider>
  );
}
