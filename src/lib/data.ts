import type { StanyData } from '../types';

/** Loads the prebuilt stany atlas snapshot from `public/data/stany.json`. */
export async function loadStanyData(): Promise<StanyData> {
  const url = `${import.meta.env.BASE_URL}data/stany.json`;
  // Always revalidate: a rebuilt atlas should not stick in the browser cache.
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`Не удалось загрузить данные: stany (${res.status})`);
  }
  return (await res.json()) as StanyData;
}
