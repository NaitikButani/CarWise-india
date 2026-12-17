/**
 * INDIAN CURRENCY & SPEC FORMATTING HELPERS
 * - Formats prices in Indian style: ₹12,50,000 and ₹12.50 Lakh / ₹1.20 Crore
 * - Safely formats unavailable specs as 'N/A' without inventing numbers.
 */

export function formatINR(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount)) || Number(amount) <= 0) {
    return 'Price TBA';
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(Number(amount)));
}

export function formatLakhs(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount)) || Number(amount) <= 0) {
    return 'Price TBA';
  }
  const num = Number(amount);
  if (num >= 10000000) {
    return `₹${(num / 10000000).toFixed(2)} Crore`;
  }
  return `₹${(num / 100000).toFixed(2)} Lakh`;
}

export function formatSpec(value, suffix = '') {
  if (value === null || value === undefined || value === '') {
    return 'N/A';
  }
  return suffix ? `${value} ${suffix}` : String(value);
}
