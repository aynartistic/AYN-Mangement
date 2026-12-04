export const SUPPORTED_CURRENCIES = [
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: 'Rs' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED' },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$' },
];

export function formatCurrency(amount, currencyCode = 'USD') {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode || 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    return `${currencyCode} ${safeAmount.toFixed(2)}`;
  }
}

export function formatNumber(amount, decimals = 2) {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

/**
 * Resolves the historical exchange rate from `fromCurrency` to `toCurrency`
 * applicable on `effectiveDate` (YYYY-MM-DD).
 * Never mutates old transactions when newer rates are added.
 */
export function resolveExchangeRate(fromCurrency, toCurrency, effectiveDate, rates) {
  const from = (fromCurrency || 'USD').toUpperCase();
  const to = (toCurrency || 'USD').toUpperCase();

  if (from === to) {
    return { rate: 1, source: 'identity' };
  }

  const directCandidates = rates
    .filter(
      (r) =>
        r.fromCurrency === from &&
        r.toCurrency === to &&
        r.rate > 0 &&
        r.effectiveDate <= effectiveDate
    )
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));

  if (directCandidates.length > 0) {
    const active = directCandidates.find((r) => r.isActive) ?? directCandidates[0];
    return { rate: active.rate, source: 'direct' };
  }

  const inverseCandidates = rates
    .filter(
      (r) =>
        r.fromCurrency === to &&
        r.toCurrency === from &&
        r.rate > 0 &&
        r.effectiveDate <= effectiveDate
    )
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));

  if (inverseCandidates.length > 0) {
    const active = inverseCandidates.find((r) => r.isActive) ?? inverseCandidates[0];
    return { rate: Number((1 / active.rate).toFixed(6)), source: 'inverse' };
  }

  const anyDirect = rates
    .filter((r) => r.fromCurrency === from && r.toCurrency === to && r.isActive && r.rate > 0)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
  if (anyDirect.length > 0) {
    return { rate: anyDirect[0].rate, source: 'direct' };
  }

  const anyInverse = rates
    .filter((r) => r.fromCurrency === to && r.toCurrency === from && r.isActive && r.rate > 0)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
  if (anyInverse.length > 0) {
    return { rate: Number((1 / anyInverse[0].rate).toFixed(6)), source: 'inverse' };
  }

  return { rate: 1, source: 'fallback' };
}

export function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatDateDisplay(dateStr, format = 'YYYY-MM-DD') {
  if (!dateStr) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!match) return dateStr;
  const [, yyyy, mm, dd] = match;
  if (format === 'DD/MM/YYYY') return `${dd}/${mm}/${yyyy}`;
  if (format === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
  if (format === 'DD MMM YYYY') {
    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    const mIdx = Math.max(0, Math.min(11, Number(mm) - 1));
    return `${dd} ${monthNames[mIdx]} ${yyyy}`;
  }
  return `${yyyy}-${mm}-${dd}`;
}

export function todayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
