import { describe, expect, it } from 'vitest';
import type { StanyBackdrop, StanyRegion } from '../types';
import {
  TILE_RETRY_DELAYS_MS,
  TILE_SETTLE_MS,
  availableMapLayers,
  canvasPointToLonLat,
  maxViewZoom,
  nextTileAttempt,
  pickTileZoom,
  regionToCanvas,
  retryTileUrl,
  tileAttemptUrl,
  tileIntersectsRegion,
  visibleTiles,
  yandexMapsLink,
} from './mapLayers';
import { fitMap } from './mapView';
import { projectToCanvas } from './stanyMap';

const BACKDROP: StanyBackdrop = {
  image: 'stany/osm-backdrop.webp',
  zoom: 11,
  xTileMin: 1278,
  xTileMax: 1295,
  yTileMin: 638,
  yTileMax: 659,
  width: 4608,
  height: 5632,
  attribution: '© OpenStreetMap contributors',
};

/** Sheet size of the 9:11 atlas on a 1366×905 desktop frame (fits by height). */
const DESKTOP_FRAME = { width: 1366, height: 905 };
const DESKTOP_SHEET = fitMap(
  BACKDROP.width,
  BACKDROP.height,
  DESKTOP_FRAME.width,
  DESKTOP_FRAME.height,
);

function layer(id: string, key = '', baseUrl?: string) {
  const found = availableMapLayers(key, baseUrl).find((item) => item.id === id);
  if (!found) {
    throw new Error(`missing layer ${id}`);
  }
  return found;
}

describe('mapLayers', () => {
  it('offers OSM, topo, satellite, Mende and PGM without configuration', () => {
    const layers = availableMapLayers();
    expect(layers.map((item) => item.id)).toEqual(['osm', 'topo', 'satellite', 'mende', 'pgm']);
    expect(layers[0].attribution).toBe('© OpenStreetMap contributors');
    expect(layers[0].tileUrl(10, 20, 5)).toBe('https://tile.openstreetmap.org/5/10/20.png');
    expect(layers[1].tileUrl(10, 20, 5)).toMatch(/^https:\/\/[abc]\.tile\.opentopomap\.org\/5\/10\/20\.png$/);
    expect(layers[2].tileUrl(10, 20, 5)).toBe(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/5/20/10',
    );
  });

  it('offers Mende and PGM after satellite and before Yandex with AVIF and WebP tiles', () => {
    expect(availableMapLayers('key').map((item) => item.id)).toEqual([
      'osm',
      'topo',
      'satellite',
      'mende',
      'pgm',
      'yandex',
    ]);
    const mende = layer('mende');
    expect(mende.label).toBe('Менде');
    expect(mende.title).toBe('Карта Менде 1859–1861 гг.');
    expect(mende.attribution).toBe('Карта Менде 1859–1861 гг. · © OpenStreetMap contributors');
    expect(mende.attributionUrl).toBe('https://www.openstreetmap.org/copyright');
    expect(mende.maxZoom).toBe(14);
    expect(mende.nativeZoomLimit).toBe(true);
    expect(mende.zoomFloor).toBe(50);
    expect(mende.yandex).toBeUndefined();
    expect(mende.tileUrl(10, 20, 5)).toBe('./stany/mende/5/10/20.avif');
    expect(mende.fallbackTileUrl?.(10, 20, 5)).toBe('./stany/mende/5/10/20.webp');
    expect(layer('mende', '', '/atlas/').tileUrl(10, 20, 5)).toBe(
      '/atlas/stany/mende/5/10/20.avif',
    );
    expect(layer('mende', '', '/atlas').fallbackTileUrl?.(10, 20, 5)).toBe(
      '/atlas/stany/mende/5/10/20.webp',
    );
    expect(layer('mende', '', 'https://example.test/app/').tileUrl(10, 20, 5)).toBe(
      'https://example.test/app/stany/mende/5/10/20.avif',
    );
    expect(layer('osm').fallbackTileUrl).toBeUndefined();
  });

  it('offers PGM after Mende and before Yandex with AVIF and WebP tiles', () => {
    const pgm = layer('pgm');
    expect(pgm.label).toBe('ПГМ');
    expect(pgm.title).toBe('Планы генерального межевания 1805–1809 гг.');
    expect(pgm.attribution).toBe(
      'Планы генерального межевания 1805–1809 гг. · © OpenStreetMap contributors',
    );
    expect(pgm.attributionUrl).toBe('https://www.openstreetmap.org/copyright');
    expect(pgm.maxZoom).toBe(13);
    expect(pgm.nativeZoomLimit).toBe(true);
    expect(pgm.zoomFloor).toBeUndefined();
    expect(pgm.yandex).toBeUndefined();
    expect(pgm.tileUrl(10, 20, 5)).toBe('./stany/pgm/5/10/20.avif');
    expect(pgm.fallbackTileUrl?.(10, 20, 5)).toBe('./stany/pgm/5/10/20.webp');
    expect(layer('pgm', '', '/atlas/').tileUrl(10, 20, 5)).toBe('/atlas/stany/pgm/5/10/20.avif');
    expect(layer('pgm', '', '/atlas/').fallbackTileUrl?.(10, 20, 5)).toBe(
      '/atlas/stany/pgm/5/10/20.webp',
    );
    expect(layer('pgm', '', '/atlas').tileUrl(10, 20, 5)).toBe('/atlas/stany/pgm/5/10/20.avif');
    expect(layer('pgm', '', '/atlas').fallbackTileUrl?.(10, 20, 5)).toBe(
      '/atlas/stany/pgm/5/10/20.webp',
    );
    expect(layer('pgm', '', 'https://example.test/app/').tileUrl(10, 20, 5)).toBe(
      'https://example.test/app/stany/pgm/5/10/20.avif',
    );
    expect(layer('pgm', '', 'https://example.test/app/').fallbackTileUrl?.(10, 20, 5)).toBe(
      'https://example.test/app/stany/pgm/5/10/20.webp',
    );
  });

  it('picks zooms for PGM and emits pgm tile keys with WebP fallback', () => {
    const pgm = layer('pgm');
    expect(pickTileZoom(BACKDROP, pgm, 390)).toBe(8);
    expect(pickTileZoom(BACKDROP, pgm, DESKTOP_SHEET.width)).toBe(9);
    expect(pickTileZoom(BACKDROP, pgm, DESKTOP_SHEET.width, 1000)).toBe(13);
    const tiles = visibleTiles({
      backdrop: BACKDROP,
      layer: pgm,
      frameWidth: DESKTOP_FRAME.width,
      frameHeight: DESKTOP_FRAME.height,
      sheetWidth: DESKTOP_SHEET.width,
      sheetHeight: DESKTOP_SHEET.height,
    });
    expect(tiles).toHaveLength(30);
    expect(tiles[0]).toMatchObject({
      x: 319,
      y: 159,
      z: 9,
      key: 'pgm:9:319:159',
      url: './stany/pgm/9/319/159.avif',
      fallbackUrl: './stany/pgm/9/319/159.webp',
    });
    expect(
      tiles.every((tile) => tile.url.endsWith('.avif') && tile.fallbackUrl?.endsWith('.webp')),
    ).toBe(true);
    expect(tileAttemptUrl(tiles[0], 1)).toBe('./stany/pgm/9/319/159.webp');
    const phone = visibleTiles({
      backdrop: BACKDROP,
      layer: pgm,
      frameWidth: 390,
      frameHeight: 844,
      sheetWidth: 390,
      sheetHeight: (390 * BACKDROP.height) / BACKDROP.width,
    });
    expect(phone.length).toBeGreaterThan(0);
    expect(phone.every((tile) => tile.z === 8)).toBe(true);
    expect(phone[0].key).toBe('pgm:8:159:79');
    expect(phone[0].url).toBe('./stany/pgm/8/159/79.avif');
    expect(phone[0].fallbackUrl).toBe('./stany/pgm/8/159/79.webp');
  });

  it('picks phone and desktop zooms for Mende and emits AVIF with WebP fallback URLs', () => {
    const mende = layer('mende');
    expect(pickTileZoom(BACKDROP, mende, 390)).toBe(8);
    expect(pickTileZoom(BACKDROP, mende, DESKTOP_SHEET.width)).toBe(9);
    expect(pickTileZoom(BACKDROP, mende, DESKTOP_SHEET.width, 1000)).toBe(14);
    const tiles = visibleTiles({
      backdrop: BACKDROP,
      layer: mende,
      frameWidth: DESKTOP_FRAME.width,
      frameHeight: DESKTOP_FRAME.height,
      sheetWidth: DESKTOP_SHEET.width,
      sheetHeight: DESKTOP_SHEET.height,
    });
    expect(tiles).toHaveLength(30);
    expect(tiles[0]).toMatchObject({
      x: 319,
      y: 159,
      z: 9,
      key: 'mende:9:319:159',
      url: './stany/mende/9/319/159.avif',
      fallbackUrl: './stany/mende/9/319/159.webp',
    });
    expect(
      tiles.every((tile) => tile.url.endsWith(`.avif`) && tile.fallbackUrl?.endsWith('.webp')),
    ).toBe(true);
    expect(tiles.every((tile) => tile.url.includes(`/${tile.z}/${tile.x}/${tile.y}.avif`))).toBe(
      true,
    );
    const phone = visibleTiles({
      backdrop: BACKDROP,
      layer: mende,
      frameWidth: 390,
      frameHeight: 844,
      sheetWidth: 390,
      sheetHeight: (390 * BACKDROP.height) / BACKDROP.width,
    });
    expect(phone.length).toBeGreaterThan(0);
    expect(phone.every((tile) => tile.z === 8)).toBe(true);
    expect(phone[0].key).toBe('mende:8:159:79');
    expect(phone[0].url).toBe('./stany/mende/8/159/79.avif');
    expect(phone[0].fallbackUrl).toBe('./stany/mende/8/159/79.webp');
    const osmTile = visibleTiles({
      backdrop: BACKDROP,
      layer: layer('osm'),
      frameWidth: DESKTOP_FRAME.width,
      frameHeight: DESKTOP_FRAME.height,
      sheetWidth: DESKTOP_SHEET.width,
      sheetHeight: DESKTOP_SHEET.height,
    })[0];
    expect(osmTile.fallbackUrl).toBeUndefined();
  });

  it('tries WebP after a failed AVIF and then retries with a cache-busting marker', () => {
    const mendeTile = {
      url: './stany/mende/9/319/159.avif',
      fallbackUrl: './stany/mende/9/319/159.webp',
    };
    expect(tileAttemptUrl(mendeTile, 0)).toBe('./stany/mende/9/319/159.avif');
    expect(tileAttemptUrl(mendeTile, 1)).toBe('./stany/mende/9/319/159.webp');
    expect(tileAttemptUrl(mendeTile, 2)).toBe('./stany/mende/9/319/159.webp?_retry=1');
    expect(tileAttemptUrl(mendeTile, 3)).toBe('./stany/mende/9/319/159.webp?_retry=2');
    const osmTile = { url: 'https://tile.openstreetmap.org/19/123/456.png' };
    expect(tileAttemptUrl(osmTile, 0)).toBe(osmTile.url);
    expect(tileAttemptUrl(osmTile, 1)).toBe(`${osmTile.url}?_retry=1`);
    expect(tileAttemptUrl(osmTile, 2)).toBe(`${osmTile.url}?_retry=2`);
    const yandexTile = { url: layer('yandex', 'key').tileUrl(10, 20, 5) };
    expect(tileAttemptUrl(yandexTile, 2)).toBe(`${yandexTile.url}&_retry=2`);
    expect(nextTileAttempt(0, false)).toEqual({ attempt: 1, delay: 600 });
    expect(nextTileAttempt(1, false)).toEqual({ attempt: 2, delay: 1500 });
    expect(nextTileAttempt(2, false)).toBeNull();
    expect(nextTileAttempt(0, true)).toEqual({ attempt: 1, delay: 0 });
    expect(nextTileAttempt(1, true)).toEqual({ attempt: 2, delay: 600 });
    expect(nextTileAttempt(2, true)).toEqual({ attempt: 3, delay: 1500 });
    expect(nextTileAttempt(3, true)).toBeNull();
  });

  it('adds Yandex only with a non-empty key and uses the official Tiles API', () => {
    expect(availableMapLayers('   ').map((item) => item.id)).not.toContain('yandex');
    const yandex = layer('yandex', '  secret key  ');
    expect(yandex.yandex).toBe(true);
    expect(yandex.attribution).toBe('© Яндекс');
    expect(yandex.tileUrl(10, 20, 5)).toBe(
      'https://tiles.api-maps.yandex.ru/v1/tiles/?apikey=secret%20key&lang=ru_RU&l=map&projection=web_mercator&x=10&y=20&z=5',
    );
  });

  it('picks a tile zoom close to native resolution for the on-screen sheet', () => {
    const osm = layer('osm');
    const sheet = DESKTOP_SHEET.width;
    // 1366×905 overview: the sheet is 740.45 px wide; slightly sharper z9 wins over z8.
    expect(pickTileZoom(BACKDROP, osm, sheet)).toBe(9);
    // At 150% the z9 tiles are about native size; at 200% z10 is the nearest sharp level.
    expect(pickTileZoom(BACKDROP, osm, sheet, 1.5)).toBe(9);
    expect(pickTileZoom(BACKDROP, osm, sheet, 2)).toBe(10);
    expect(pickTileZoom(BACKDROP, osm, sheet, 100)).toBe(15);
    // A phone-width sheet (390 px) picks z8.
    expect(pickTileZoom(BACKDROP, osm, 390)).toBe(8);
    expect(pickTileZoom(BACKDROP, osm, 0)).toBe(11);
    // Page pinch zoom adds device pixels per CSS pixel.
    expect(pickTileZoom(BACKDROP, osm, sheet, 1, 2)).toBe(10);
    // The layer max zoom caps the choice.
    expect(pickTileZoom(BACKDROP, layer('topo'), sheet, 1000)).toBe(17);
    // High-DPI screens and non-integer browser zoom ask for a sharper tile level.
    expect(pickTileZoom(BACKDROP, osm, sheet, 1, 1, 2)).toBe(10);
    expect(pickTileZoom(BACKDROP, osm, sheet, 1.5, 1.25, 1.25)).toBe(10);
    expect(pickTileZoom(BACKDROP, osm, sheet, 1, Number.NaN, 0)).toBe(9);
  });

  it('reaches street-level tiles at the maximum zoom', () => {
    const sheet = DESKTOP_SHEET.width;
    expect(pickTileZoom(BACKDROP, layer('osm'), sheet, 2048)).toBe(19);
    expect(pickTileZoom(BACKDROP, layer('osm'), 390, 2048)).toBe(19);
    expect(pickTileZoom(BACKDROP, layer('yandex', 'key'), sheet, 2048)).toBe(20);
    const tiles = visibleTiles({
      backdrop: BACKDROP,
      layer: layer('osm'),
      frameWidth: DESKTOP_FRAME.width,
      frameHeight: DESKTOP_FRAME.height,
      sheetWidth: sheet,
      sheetHeight: DESKTOP_SHEET.height,
      zoom: 2048,
    });
    expect(tiles.length).toBeGreaterThan(0);
    expect(tiles.length).toBeLessThan(64);
    expect(tiles.every((tile) => tile.z === 19)).toBe(true);
    for (const tile of tiles) {
      expect(tile.left + tile.width).toBeGreaterThan(0);
      expect(tile.left).toBeLessThan(100);
      expect(tile.top + tile.height).toBeGreaterThan(0);
      expect(tile.top).toBeLessThan(100);
    }
  });

  it('covers the overview sheet with a small mosaic of the saved extent', () => {
    const tiles = visibleTiles({
      backdrop: BACKDROP,
      layer: layer('osm'),
      frameWidth: DESKTOP_FRAME.width,
      frameHeight: DESKTOP_FRAME.height,
      sheetWidth: DESKTOP_SHEET.width,
      sheetHeight: DESKTOP_SHEET.height,
    });
    expect(tiles).toHaveLength(30);
    expect(tiles[0]).toMatchObject({
      x: 319,
      y: 159,
      z: 9,
      key: 'osm:9:319:159',
      left: (-512 / BACKDROP.width) * 100,
      top: (-512 / BACKDROP.height) * 100,
      width: (1024 / BACKDROP.width) * 100,
      height: (1024 / BACKDROP.height) * 100,
    });
    expect(tiles.every((tile) => tile.x >= 319 && tile.x <= 323)).toBe(true);
    expect(tiles.every((tile) => tile.y >= 159 && tile.y <= 164)).toBe(true);
    // The mosaic spans the whole sheet canvas horizontally and vertically.
    expect(Math.min(...tiles.map((tile) => tile.left))).toBeLessThan(0);
    expect(
      Math.max(...tiles.map((tile) => tile.left + tile.width)),
    ).toBeGreaterThanOrEqual(100);
    expect(Math.min(...tiles.map((tile) => tile.top))).toBeLessThan(0);
    expect(
      Math.max(...tiles.map((tile) => tile.top + tile.height)),
    ).toBeGreaterThanOrEqual(100);
  });

  it('loads only the visible part of the sheet when zoomed in', () => {
    const frameWidth = 1000;
    const frameHeight = 1200;
    const sheet = fitMap(BACKDROP.width, BACKDROP.height, frameWidth, frameHeight);
    const zoom = 64;
    const tiles = visibleTiles({
      backdrop: BACKDROP,
      layer: layer('osm'),
      frameWidth,
      frameHeight,
      sheetWidth: sheet.width,
      sheetHeight: sheet.height,
      zoom,
      offsetX: -20000,
      offsetY: -25000,
    });
    expect(tiles.length).toBeGreaterThan(0);
    expect(tiles.length).toBeLessThan(60);
    expect(new Set(tiles.map((tile) => tile.key)).size).toBe(tiles.length);
    expect(tiles[0].z).toBe(15);
    // Every tile intersects the visible canvas area.
    for (const tile of tiles) {
      expect(tile.left + tile.width).toBeGreaterThan(0);
      expect(tile.left).toBeLessThan(100);
      expect(tile.top + tile.height).toBeGreaterThan(0);
      expect(tile.top).toBeLessThan(100);
      expect(tile.url).toBe(`https://tile.openstreetmap.org/15/${tile.x}/${tile.y}.png`);
    }
  });

  it('requests fewer tiles at 200% zoom than the full overview', () => {
    const zoom = 2;
    const tiles = visibleTiles({
      backdrop: BACKDROP,
      layer: layer('osm'),
      frameWidth: DESKTOP_FRAME.width,
      frameHeight: DESKTOP_FRAME.height,
      sheetWidth: DESKTOP_SHEET.width,
      sheetHeight: DESKTOP_SHEET.height,
      zoom,
    });
    // Visible sheet at 2× is 683×452.5 px of 740.45×905: z10 tiles only there.
    expect(tiles.every((tile) => tile.z === 10)).toBe(true);
    expect(tiles.length).toBeGreaterThan(30);
    expect(tiles.length).toBeLessThan(70);
    // Centre tile is present, the far bottom row of the sheet is not.
    expect(tiles.some((tile) => tile.x === 643 && tile.y === 324)).toBe(true);
    expect(tiles.every((tile) => tile.x >= 639 && tile.x <= 647)).toBe(true);
    expect(tiles.every((tile) => tile.y >= 321 && tile.y <= 327)).toBe(true);
  });

  it('returns nothing for an empty frame and keeps tiles inside the world', () => {
    const osm = layer('osm');
    expect(
      visibleTiles({
        backdrop: BACKDROP,
        layer: osm,
        frameWidth: 0,
        frameHeight: 0,
        sheetWidth: DESKTOP_SHEET.width,
        sheetHeight: DESKTOP_SHEET.height,
      }),
    ).toEqual([]);
    expect(
      visibleTiles({
        backdrop: BACKDROP,
        layer: osm,
        frameWidth: DESKTOP_FRAME.width,
        frameHeight: DESKTOP_FRAME.height,
        sheetWidth: 0,
        sheetHeight: 0,
      }),
    ).toEqual([]);
    // A stale offset that puts the whole sheet outside the frame yields no tiles.
    expect(
      visibleTiles({
        backdrop: BACKDROP,
        layer: osm,
        frameWidth: 1366,
        frameHeight: 905,
        sheetWidth: DESKTOP_SHEET.width,
        sheetHeight: DESKTOP_SHEET.height,
        zoom: 1.5,
        offsetX: 50000,
      }),
    ).toEqual([]);
    const tiles = visibleTiles({
      backdrop: BACKDROP,
      layer: osm,
      frameWidth: 500,
      frameHeight: 600,
      sheetWidth: 490.909,
      sheetHeight: 600,
      zoom: 1,
    });
    expect(tiles.length).toBeGreaterThan(0);
    expect(tiles.every((tile) => tile.x >= 0 && tile.y >= 0)).toBe(true);
    expect(tiles.every((tile) => tile.x < 2 ** tile.z && tile.y < 2 ** tile.z)).toBe(true);
  });

  it('inverts projectToCanvas for the Yandex open-in-maps link', () => {
    const points: Array<[number, number]> = [
      [0, 0],
      [BACKDROP.width / 2, BACKDROP.height / 2],
      [BACKDROP.width, BACKDROP.height],
    ];
    for (const [x, y] of points) {
      const { lon, lat } = canvasPointToLonLat(x, y, BACKDROP);
      const back = projectToCanvas(lon, lat, BACKDROP);
      expect(back.x).toBeCloseTo(x, 6);
      expect(back.y).toBeCloseTo(y, 6);
    }
    const center = canvasPointToLonLat(BACKDROP.width / 2, BACKDROP.height / 2, BACKDROP);
    expect(center.lon).toBeCloseTo(46.23, 2);
    expect(center.lat).toBeCloseTo(54.88, 2);
  });

  it('builds the Yandex open-in-maps link for the visible map centre', () => {
    const yandex = layer('yandex', 'secret');
    const sheetWidth = DESKTOP_SHEET.width;
    const sheetHeight = DESKTOP_SHEET.height;
    expect(yandexMapsLink(BACKDROP, yandex, sheetWidth, sheetHeight)).toBe(
      'https://yandex.ru/maps/?ll=46.230469%2C54.876607&z=9',
    );
    expect(yandexMapsLink(BACKDROP, yandex, sheetWidth, sheetHeight, undefined, 2)).toMatch(
      /&z=10$/,
    );
    expect(
      yandexMapsLink(BACKDROP, yandex, sheetWidth, sheetHeight, undefined, 1, 2),
    ).toMatch(/&z=10$/);
    // Zooming into the bottom-right corner moves the centre south-east.
    const maxX = (sheetWidth * 2 - DESKTOP_FRAME.width) / 2;
    const maxY = (sheetHeight * 2 - DESKTOP_FRAME.height) / 2;
    const moved = yandexMapsLink(BACKDROP, yandex, sheetWidth, sheetHeight, {
      zoom: 2,
      x: -maxX,
      y: -maxY,
    });
    const expectedPoint = canvasPointToLonLat(
      ((sheetWidth / 2 + maxX / 2) / sheetWidth) * BACKDROP.width,
      ((sheetHeight / 2 + maxY / 2) / sheetHeight) * BACKDROP.height,
      BACKDROP,
    );
    expect(moved).toBe(
      `https://yandex.ru/maps/?ll=${expectedPoint.lon.toFixed(6)}%2C${expectedPoint.lat.toFixed(6)}&z=10`,
    );
    expect(expectedPoint.lon).toBeGreaterThan(46.23);
    expect(expectedPoint.lat).toBeLessThan(54.88);
  });

  it('caps native layers at 1:1 tile resolution and leaves remote layers at MAP_ZOOM_MAX', () => {
    for (const id of ['osm', 'topo', 'satellite']) {
      expect(layer(id).nativeZoomLimit).toBeUndefined();
    }
    expect(layer('yandex', 'key').nativeZoomLimit).toBeUndefined();
    const mende = layer('mende');
    const pgm = layer('pgm');
    const sheet = DESKTOP_SHEET.width;
    expect(maxViewZoom(BACKDROP, mende, sheet, 1, 1)).toBeCloseTo(50, 1);
    expect(maxViewZoom(BACKDROP, mende, 390, 1, 1)).toBeCloseTo(94.5, 1);
    expect(maxViewZoom(BACKDROP, mende, 390, 1, 3)).toBeCloseTo(50, 1);
    expect(maxViewZoom(BACKDROP, pgm, sheet, 1, 1)).toBeCloseTo(24.9, 1);
    expect(maxViewZoom(BACKDROP, pgm, 390, 1, 3)).toBeCloseTo(15.8, 1);
    expect(maxViewZoom(BACKDROP, layer('osm'), 390, 1, 3)).toBe(2048);
    expect(maxViewZoom(BACKDROP, mende, 390, 2, 1)).toBeCloseTo(50, 1);
    expect(maxViewZoom(BACKDROP, mende, 0, 1, 1)).toBe(2048);
    expect(pickTileZoom(BACKDROP, mende, sheet, 49.8, 1, 1)).toBe(14);
    expect(pickTileZoom(BACKDROP, mende, 390, 50, 1, 3)).toBe(14);
    expect(pickTileZoom(BACKDROP, mende, sheet, 100, 1, 1)).toBe(14);
    expect(pickTileZoom(BACKDROP, pgm, sheet, 24.9, 1, 1)).toBe(13);
  });

  it('projects the region polygon into canvas coordinates', () => {
    const ring: [number, number][] = [
      [45, 55.5],
      [47, 55.5],
      [47, 55.0],
      [45, 55.0],
    ];
    const region: StanyRegion = {
      kind: 'stany_region_v1',
      revision: 1,
      bufferKm: 10,
      source: { uyezd: 'alatyr', ringPoints: 4, areaKm2: 0 },
      areaKm2: 0,
      bbox: { lonMin: 45, lonMax: 47, latMin: 55.0, latMax: 55.5 },
      ring,
    };
    const canvas = regionToCanvas(region, BACKDROP);
    expect(canvas.ring).toHaveLength(4);
    for (let i = 0; i < ring.length; i += 1) {
      const point = projectToCanvas(ring[i][0], ring[i][1], BACKDROP);
      expect(canvas.ring[i][0]).toBeCloseTo(point.x, 4);
      expect(canvas.ring[i][1]).toBeCloseTo(point.y, 4);
    }
    const xs = canvas.ring.map((p) => p[0]);
    const ys = canvas.ring.map((p) => p[1]);
    expect(canvas.xMin).toBe(Math.min(...xs));
    expect(canvas.xMax).toBe(Math.max(...xs));
    expect(canvas.yMin).toBe(Math.min(...ys));
    expect(canvas.yMax).toBe(Math.max(...ys));
  });

  it('checks rectangle-polygon intersection inclusively', () => {
    const square = [
      [10, 10],
      [20, 10],
      [20, 20],
      [10, 20],
    ] as const;
    const region = {
      ring: square,
      xMin: 10,
      yMin: 10,
      xMax: 20,
      yMax: 20,
    };
    expect(tileIntersectsRegion(12, 12, 14, 14, region)).toBe(true);
    expect(tileIntersectsRegion(20, 20, 30, 30, region)).toBe(true);
    expect(tileIntersectsRegion(15, 5, 25, 15, region)).toBe(true);
    expect(tileIntersectsRegion(-100, -100, 100, 100, region)).toBe(true);
    expect(tileIntersectsRegion(21, 21, 30, 30, region)).toBe(false);
    expect(tileIntersectsRegion(20.001, 12, 30, 14, region)).toBe(false);
    expect(tileIntersectsRegion(12, 12, 14, 14, { ring: [], xMin: 0, yMin: 0, xMax: 0, yMax: 0 })).toBe(
      false,
    );
  });

  it('drops visible tiles outside the region polygon', () => {
    const osm = layer('osm');
    const cornerA = canvasPointToLonLat(1000, 1500, BACKDROP);
    const cornerB = canvasPointToLonLat(1600, 2500, BACKDROP);
    const ring: [number, number][] = [
      [cornerA.lon, cornerA.lat],
      [cornerB.lon, cornerA.lat],
      [cornerB.lon, cornerB.lat],
      [cornerA.lon, cornerB.lat],
    ];
    const region = regionToCanvas(
      {
        kind: 'stany_region_v1',
        revision: 1,
        bufferKm: 10,
        source: { uyezd: 'alatyr', ringPoints: 4, areaKm2: 0 },
        areaKm2: 0,
        bbox: {
          lonMin: Math.min(cornerA.lon, cornerB.lon),
          lonMax: Math.max(cornerA.lon, cornerB.lon),
          latMin: Math.min(cornerA.lat, cornerB.lat),
          latMax: Math.max(cornerA.lat, cornerB.lat),
        },
        ring,
      },
      BACKDROP,
    );
    expect(region.xMin).toBeCloseTo(1000, 3);
    expect(region.xMax).toBeCloseTo(1600, 3);
    expect(region.yMin).toBeCloseTo(1500, 3);
    expect(region.yMax).toBeCloseTo(2500, 3);
    const base = {
      backdrop: BACKDROP,
      layer: osm,
      frameWidth: 10000,
      frameHeight: 10000,
      sheetWidth: BACKDROP.width,
      sheetHeight: BACKDROP.height,
    };
    const filtered = visibleTiles({ ...base, region });
    expect(filtered).toHaveLength(20);
    expect(filtered.every((tile) => tile.z === 11)).toBe(true);
    expect(filtered.every((tile) => tile.x >= 1281 && tile.x <= 1284)).toBe(true);
    expect(filtered.every((tile) => tile.y >= 643 && tile.y <= 647)).toBe(true);
    const keys = filtered.map((tile) => tile.key);
    expect(keys).toContain('osm:11:1281:643');
    expect(keys).toContain('osm:11:1284:647');
    const all = visibleTiles(base);
    expect(all.length).toBeGreaterThan(filtered.length);
    expect(all.length).toBe(396);
  });

  it('retries rate-limited tiles with a cache-busting marker after a settle delay', () => {
    expect(TILE_SETTLE_MS).toBeGreaterThanOrEqual(200);
    expect(TILE_SETTLE_MS).toBeLessThanOrEqual(400);
    expect(TILE_RETRY_DELAYS_MS.length).toBeGreaterThanOrEqual(2);
    expect([...TILE_RETRY_DELAYS_MS]).toEqual([...TILE_RETRY_DELAYS_MS].sort((a, b) => a - b));
    const osmUrl = 'https://tile.openstreetmap.org/19/123/456.png';
    expect(retryTileUrl(osmUrl, 0)).toBe(osmUrl);
    expect(retryTileUrl(osmUrl, 1)).toBe(`${osmUrl}?_retry=1`);
    expect(retryTileUrl(osmUrl, 2)).toBe(`${osmUrl}?_retry=2`);
    const yandex = layer('yandex', 'key');
    const yandexUrl = yandex.tileUrl(10, 20, 5);
    expect(retryTileUrl(yandexUrl, 0)).toBe(yandexUrl);
    expect(retryTileUrl(yandexUrl, 2)).toBe(`${yandexUrl}&_retry=2`);
  });
});
