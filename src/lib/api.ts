import cachedImages from './cached-images.json';
const localPhotos = new Set(cachedImages);

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const userId = typeof window !== 'undefined' ? localStorage.getItem('airbnb-user') || '1' : '1';
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'X-User-Id': userId, ...options.headers },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const detail = data.detail;
    throw new Error(typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map((d: {msg: string}) => d.msg).join('. ') : 'Something went wrong. Please try again.');
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}
export const money = (amount: number) => `₹${Math.round(amount).toLocaleString('en-IN')}`;
export function dateISO(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function addDays(value: string, days: number) {
  const date = new Date(value + 'T12:00:00'); date.setDate(date.getDate() + days); return dateISO(date);
}
export function dayCount(start: string, end: string) {
  return Math.round((Date.parse(end + 'T12:00:00Z') - Date.parse(start + 'T12:00:00Z')) / 86400000);
}
export function prettyDate(date: string, opts?: Intl.DateTimeFormatOptions) {
  return new Date(date + 'T12:00:00').toLocaleDateString('en-IN', opts || { day: 'numeric', month: 'short' });
}
export function photo(url: string, width = 700) {
  if (!url) return '/icon.svg';
  if (!url.startsWith('https://images.unsplash.com/')) return url;
  const id = new URL(url).pathname.slice(1);
  if (localPhotos.has(id)) return `/stay-images/${id}/image.jpg`;
  return `${url.split('?')[0]}?auto=format&fit=crop&w=${width}&q=80`;
}
