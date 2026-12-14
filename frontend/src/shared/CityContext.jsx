/**
 * SHARED CITY, ON-ROAD RTO & FUEL PRICE CONTEXT
 * =============================================
 * Summary of what this context does:
 * 1. Concept: Stores the user's selected Indian city (`Mumbai`, `Delhi`, `Bengaluru`, etc.)
 *    so on-road estimates and fuel costs reflect real state-by-state differences.
 * 2. Algorithm:
 *    - Loads city fuel & RTO multiplier records from `GET /api/fuel-prices`.
 *    - Exposes `estimateOnRoad(exShowroomInr)` using `cityInfo.rto_multiplier`.
 *    - Feeds live city Petrol / Diesel / CNG / EV rates into TCO, Compare & Petrol vs EV.
 */

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api';

const FALLBACK_CITIES = [
  { city: 'Mumbai', rto_multiplier: 1.15, petrol_inr: 103.44, diesel_inr: 89.97, cng_inr: 77.0, electricity_inr: 8.5, source: 'fallback', updated_at: '' },
  { city: 'Delhi', rto_multiplier: 1.11, petrol_inr: 94.77, diesel_inr: 87.67, cng_inr: 75.09, electricity_inr: 7.5, source: 'fallback', updated_at: '' },
  { city: 'Bengaluru', rto_multiplier: 1.19, petrol_inr: 102.86, diesel_inr: 88.94, cng_inr: 82.0, electricity_inr: 8.0, source: 'fallback', updated_at: '' },
  { city: 'Chennai', rto_multiplier: 1.16, petrol_inr: 100.75, diesel_inr: 92.34, cng_inr: 85.0, electricity_inr: 7.5, source: 'fallback', updated_at: '' },
  { city: 'Hyderabad', rto_multiplier: 1.16, petrol_inr: 107.41, diesel_inr: 95.65, cng_inr: 90.0, electricity_inr: 8.0, source: 'fallback', updated_at: '' },
  { city: 'Pune', rto_multiplier: 1.15, petrol_inr: 104.08, diesel_inr: 90.61, cng_inr: 87.0, electricity_inr: 8.5, source: 'fallback', updated_at: '' },
  { city: 'Kolkata', rto_multiplier: 1.12, petrol_inr: 104.95, diesel_inr: 91.76, cng_inr: 85.0, electricity_inr: 8.0, source: 'fallback', updated_at: '' },
  { city: 'Ahmedabad', rto_multiplier: 1.1, petrol_inr: 94.65, diesel_inr: 90.32, cng_inr: 78.9, electricity_inr: 7.0, source: 'fallback', updated_at: '' },
  { city: 'Jaipur', rto_multiplier: 1.13, petrol_inr: 104.72, diesel_inr: 90.21, cng_inr: 89.0, electricity_inr: 8.0, source: 'fallback', updated_at: '' },
];

const CityContext = createContext(null);

export function CityProvider({ children }) {
  const [city, setCityState] = useState(() => {
    try {
      return localStorage.getItem('carwise_city') || 'Mumbai';
    } catch {
      return 'Mumbai';
    }
  });
  const [cities, setCities] = useState(FALLBACK_CITIES);

  const refreshFuelPrices = () => {
    api
      .getFuelPrices()
      .then((res) => {
        if (Array.isArray(res?.cities) && res.cities.length > 0) {
          setCities(res.cities);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshFuelPrices();
  }, []);

  const setCity = (nextCity) => {
    setCityState(nextCity);
    try {
      localStorage.setItem('carwise_city', nextCity);
    } catch {
      // Ignore storage errors
    }
  };

  const cityInfo = useMemo(
    () => cities.find((c) => c.city.toLowerCase() === city.toLowerCase()) || cities[0],
    [cities, city]
  );

  const estimateOnRoad = (exShowroomInr) => {
    if (!exShowroomInr || exShowroomInr <= 0) return 0;
    return Math.round(exShowroomInr * (cityInfo?.rto_multiplier || 1.15));
  };

  return (
    <CityContext.Provider
      value={{
        city: cityInfo?.city || city,
        setCity,
        cities,
        cityInfo,
        estimateOnRoad,
        refreshFuelPrices,
      }}
    >
      {children}
    </CityContext.Provider>
  );
}

export function useCity() {
  const ctx = useContext(CityContext);
  if (!ctx) throw new Error('useCity must be used inside CityProvider');
  return ctx;
}
