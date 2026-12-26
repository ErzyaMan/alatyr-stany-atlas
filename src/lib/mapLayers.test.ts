import { describe, expect, it } from 'vitest';
import type { StanyBackdrop } from '../types';
import {
  availableMapLayers,
  canvasPointToLonLat,
  pickTileZoom,
  visibleTiles,
  yandexMapsLink,
} from './mapLayers';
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

function layer(id: string, key = '') {
  const found = availableMapLayers(key).find((item) => item.id === id);
  if (!found) {
    throw new Error(`missing layer ${id}`);
  }
  return found;
}

describe('mapLayers', () => {
  it('offers OSM, topo and satellite without configuration', () => {
    const layers = availableMapLayers();
    expect(layers.map((item) => item.id)).toEqual(['osm', 'topo', 'satellite']);
    expect(layers[0].attribution).toBe('© OpenStreetMap contributors');
    expect(layers[0].tileUrl(10, 20, 5)).toBe('https://tile.openstreetmap.org/5/10/20.png');
    expect(layers[1].tileUrl(10, 20, 5)).toMatch(/^https:\/\/[abc]\.tile\.opentopomap\.org\/5\/10\/20\.png$/);
    expect(layers[2].tileUrl(10, 20, 5)).toBe(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/5/20/10',
    );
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

  it('picks a tile zoom close to native resolution for the current screen', () => {
    const osm = layer('osm');
    expect(pickTileZoom(BACKDROP, osm, 1366)).toBe(9);
    expect(pickTileZoom(BACKDROP, osm, 1366, 1.5)).toBe(10);
    expect(pickTileZoom(BACKDROP, osm, 1366, 100)).toBe(16);
    expect(pickTileZoom(BACKDROP, osm, 348)).toBe(7);
    expect(pickTileZoom(BACKDROP, osm, 0)).toBe(11);
    // Page pinch zoom adds device pixels per CSS pixel.
    expect(pickTileZoom(BACKDROP, osm, 1366, 1, 2)).toBe(10);
    // The layer max zoom caps the choice.
    expect(pickTileZoom(BACKDROP, layer('topo'), 1366, 1000)).toBe(17);
    // High-DPI screens and non-integer browser zoom ask for a sharper tile level.
    expect(pickTileZoom(BACKDROP, osm, 1366, 1, 1, 2)).toBe(10);
    expect(pickTileZoom(BACKDROP, osm, 1366, 1, 1.25, 1.25)).toBe(10);
    expect(pickTileZoom(BACKDROP, osm, 1366, 1, Number.NaN, 0)).toBe(9);
  });

  it('covers the overview with a small mosaic of the saved extent', () => {
    const mapWidth = 1366;
    const mapHeight = (mapWidth * BACKDROP.height) / BACKDROP.width;
    const tiles = visibleTiles({
      backdrop: BACKDROP,
      layer: layer('osm'),
      mapWidth,
      mapHeight,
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
    // The mosaic spans the whole canvas horizontally and vertically.
    expect(Math.min(...tiles.map((tile) => tile.left))).toBeLessThan(0);
    expect(
      Math.max(...tiles.map((tile) => tile.left + tile.width)),
    ).toBeGreaterThanOrEqual(100);
    expect(Math.min(...tiles.map((tile) => tile.top))).toBeLessThan(0);
    expect(
      Math.max(...tiles.map((tile) => tile.top + tile.height)),
    ).toBeGreaterThanOrEqual(100);
  });

  it('loads only the visible part of the map when zoomed in', () => {
    const mapWidth = 1000;
    const mapHeight = 1200;
    const zoom = 64;
    const tiles = visibleTiles({
      backdrop: BACKDROP,
      layer: layer('osm'),
      mapWidth,
      mapHeight,
      zoom,
      offsetX: -12000,
      offsetY: -15000,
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

  it('returns nothing for an empty frame and keeps tiles inside the world', () => {
    const osm = layer('osm');
    expect(
      visibleTiles({ backdrop: BACKDROP, layer: osm, mapWidth: 0, mapHeight: 0 }),
    ).toEqual([]);
    const tiles = visibleTiles({
      backdrop: BACKDROP,
      layer: osm,
      mapWidth: 500,
      mapHeight: 600,
      zoom: 1,
    });
    expect(tiles.every((tile) => tile.x >= 0 && tile.y >= 0)).toBe(true);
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
    expect(yandexMapsLink(BACKDROP, yandex, 1366, 1669.5555555555557)).toBe(
      'https://yandex.ru/maps/?ll=46.230469%2C54.876607&z=9',
    );
    expect(yandexMapsLink(BACKDROP, yandex, 1366, 1669.5555555555557, undefined, 1, 2)).toMatch(
      /&z=10$/,
    );
    // Zooming into the bottom-right quadrant moves the centre south-east.
    const moved = yandexMapsLink(BACKDROP, yandex, 1366, 1669.5555555555557, {
      zoom: 2,
      x: -1366,
      y: -1669.5555555555557,
    });
    expect(moved).toBe('https://yandex.ru/maps/?ll=47.021484%2C54.316523&z=10');
  });
});
