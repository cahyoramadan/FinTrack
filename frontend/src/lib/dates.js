const pad = n => String(n).padStart(2, '0');
const monthName = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' });
const shortMonth = new Intl.DateTimeFormat('id-ID', { month: 'short' });
const dayName = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const fullDayName = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const thisMonth = () => today().slice(0, 7);
export const monthLabel = month => monthName.format(new Date(`${month}-01T00:00`));
export const shortMonthLabel = month => shortMonth.format(new Date(`${month}-01T00:00`));
export const dayLabel = day => dayName.format(new Date(`${day}T00:00`));
export const fullDayLabel = day => fullDayName.format(new Date(`${day}T00:00`));

export function shiftDay(day, delta) {
  const [year, month, date] = day.split('-').map(Number);
  const d = new Date(year, month - 1, date + delta);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function shiftMonth(month, delta) {
  const [year, index] = month.split('-').map(Number);
  const d = new Date(year, index - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function monthsEndingAt(month, count) {
  const [year, index] = month.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(year, index - count + i, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  });
}
