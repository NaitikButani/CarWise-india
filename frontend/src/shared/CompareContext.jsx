/**
 * SHARED COMPARE CONTEXT (2-4 CARS)
 * Keeps the user's shortlisted car IDs synced across Car Listings,
 * Car Details, and the Side-by-Side Comparison page.
 */

import { createContext, useContext, useState } from 'react';

const CompareContext = createContext(null);

export function CompareProvider({ children }) {
  const [selectedIds, setSelectedIds] = useState([]);

  // Toggle a car in or out of the comparison tray (enforces max 4 cars)
  const toggleCompare = (carId) => {
    setSelectedIds((prev) => {
      if (prev.includes(carId)) {
        return prev.filter((id) => id !== carId);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), carId]; // Drop oldest if user picks a 5th car
      }
      return [...prev, carId];
    });
  };

  const clearCompare = () => setSelectedIds([]);

  return (
    <CompareContext.Provider value={{ selectedIds, setSelectedIds, toggleCompare, clearCompare }}>
      {children}
    </CompareContext.Provider>
  );
}

export function useCompare() {
  const ctx = useContext(CompareContext);
  if (!ctx) {
    throw new Error('useCompare must be used inside CompareProvider');
  }
  return ctx;
}
