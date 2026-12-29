import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { StanyBackdrop } from '../types';
import type { VisibleTile } from '../lib/mapLayers';
import { StanyTileLayer } from './StanyTileLayer';

const BACKDROP: StanyBackdrop = {
  image: 'stany/osm-backdrop.webp',
  zoom: 11,
  xTileMin: 1278,
  xTileMax: 1295,
  yTileMin: 638,
  yTileMax: 665,
  width: 4608,
  height: 7168,
  attribution: '© OpenStreetMap contributors',
};

const TILE: VisibleTile = {
  key: 'mende:14:10287:5214',
  url: './stany/mende/14/10287/5214.avif',
  fallbackUrl: './stany/mende/14/10287/5214.webp',
  x: 10287,
  y: 5214,
  z: 14,
  left: 43.75,
  top: 49.107142857142854,
  width: 0.6944444444444444,
  height: 0.44642857142857145,
};

function render(overrides: Partial<{
  tiles: VisibleTile[];
  failedTiles: ReadonlySet<string>;
  tileAttempts: Readonly<Record<string, number>>;
}> = {}): string {
  return renderToStaticMarkup(
    <StanyTileLayer
      backdrop={BACKDROP}
      tiles={overrides.tiles ?? [TILE]}
      failedTiles={overrides.failedTiles ?? new Set()}
      tileAttempts={overrides.tileAttempts ?? {}}
      onTileError={() => {}}
    />,
  );
}

describe('StanyTileLayer', () => {
  it('draws tiles as an SVG image layer in backdrop canvas coordinates', () => {
    const html = render();
    expect(html).toContain('<svg class="stany-map__tiles"');
    expect(html).toContain('viewBox="0 0 4608 7168"');
    expect(html).toContain('preserveAspectRatio="none"');
    expect(html).toMatch(/<image[^>]*class="stany-map__tile"/);
    expect(html).toContain('href="./stany/mende/14/10287/5214.avif"');
    expect(html).toContain('x="2016"');
    expect(html).toContain('y="3520"');
    expect(html).toContain('width="32"');
    expect(html).toContain('height="32"');
    expect(html).not.toContain('<img');
    expect(html).not.toMatch(/left:/);
    expect(html).not.toMatch(/top:/);
  });

  it('uses the fallback URL for a retry attempt', () => {
    const html = render({ tileAttempts: { [TILE.key]: 1 } });
    expect(html).toContain('href="./stany/mende/14/10287/5214.webp"');
    expect(html).not.toContain('href="./stany/mende/14/10287/5214.avif"');
  });

  it('does not render a tile that exhausted its retries', () => {
    const html = render({ failedTiles: new Set([TILE.key]) });
    expect(html).toContain('<svg class="stany-map__tiles"');
    expect(html).not.toContain('<image');
  });
});
