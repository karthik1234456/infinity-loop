/** Shared Recharts tooltip formatter with the types Recharts 3.x expects. */
export function pctFormatter(value: unknown): string {
  return `${value}%`;
}

export function currencyFormatter(value: unknown): string {
  return Number(value ?? 0).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
}

export function satisfactionFormatter(value: unknown, name: unknown): string {
  return name === 'Satisfaction' ? `${value} / 100` : `${value}%`;
}
