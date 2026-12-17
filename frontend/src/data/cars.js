/*
 * PURPOSE: Supply a small, clearly labelled fallback catalogue while the API is unavailable.
 * LIBRARIES: Plain JavaScript only; no extra package is required.
 * ALGORITHM: Export a fixed array whose fields match the card component's view model.
 * DATA FLOW: App imports previewCars -> API may replace it with live records -> CarCard renders.
 * CUSTOMIZE: Replace these illustrative examples with verified Indian-market cars and prices.
 * NOTE: Preview values and images are examples, not live offers or verified quotations.
 */
export const previewCars = [
  {
    id: "preview-tata-nexon",
    brand: "Tata",
    model: "Nexon",
    variant: "Creative+ (Preview)",
    bodyType: "SUV",
    fuel: "Petrol",
    mileage: "17.4 km/l",
    transmission: "Manual",
    price: 999000,
    image: "https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=1000&q=80",
    tag: "Compact SUV",
  },
  {
    id: "preview-maruti-fronx",
    brand: "Maruti Suzuki",
    model: "Fronx",
    variant: "Delta (Preview)",
    bodyType: "SUV",
    fuel: "Petrol",
    mileage: "21.79 km/l",
    transmission: "Manual",
    price: 799000,
    image: "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1000&q=80",
    tag: "Crossover",
  },
  {
    id: "preview-hyundai-creta",
    brand: "Hyundai",
    model: "Creta",
    variant: "EX (Preview)",
    bodyType: "SUV",
    fuel: "Diesel",
    mileage: "21.8 km/l",
    transmission: "Manual",
    price: 1199000,
    image: "https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=80",
    tag: "Family SUV",
  },
  {
    id: "preview-tata-tiago-ev",
    brand: "Tata",
    model: "Tiago EV",
    variant: "XT MR (Preview)",
    bodyType: "Hatchback",
    fuel: "Electric",
    mileage: "315 km range",
    transmission: "Automatic",
    price: 799000,
    image: "https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&w=1000&q=80",
    tag: "Electric",
  },
];
