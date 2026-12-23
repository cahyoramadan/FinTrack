const digits = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });

export const formatDigits = n => digits.format(Math.abs(Math.round(n)));

// rupiah(1000) → "Rp1.000", rupiah(-25000) → "−Rp25.000"
export const rupiah = n => (n < 0 ? '−' : '') + 'Rp' + formatDigits(n);

export const signedRupiah = (n, kind) => (kind === 'income' ? '+' : '−') + 'Rp' + formatDigits(n);

export const compactRupiah = n => 'Rp' + compact.format(n);

export const parseRupiah = text => Number(String(text).replace(/\D/g, '')) || 0;
