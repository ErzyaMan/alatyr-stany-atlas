import type { StanyData, StanyRegion } from '../types';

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

/**
 * Loads the atlas region (1624 uyezd border + buffer) from
 * `public/data/stany-region.json`; any failure yields null so the map still
 * works without clipping.
 */
export async function loadStanyRegion(): Promise<StanyRegion | null> {
  const url = `${import.meta.env.BASE_URL}data/stany-region.json`;
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) {
      return null;
    }
    return (await res.json()) as StanyRegion;
  } catch {
    return null;
  }
}
