import type { StanyBackdrop } from '../types';
import { tileAttemptUrl, type VisibleTile } from '../lib/mapLayers';

export interface StanyTileLayerProps {
  backdrop: StanyBackdrop;
  tiles: readonly VisibleTile[];
  failedTiles: ReadonlySet<string>;
  tileAttempts: Readonly<Record<string, number>>;
  onTileError: (key: string, attempt: number, hasFallback: boolean) => void;
}

/**
 * Map tiles drawn as SVG images in backdrop canvas coordinates. The sheet is
 * scaled by a CSS transform tens of times at the zoom ceiling; regular <img>
 * boxes would be pixel-snapped in unscaled CSS px, opening 1 px seams between
 * tile rows (up to ×30–60 on screen) where the fallback backdrop bleeds
 * through. SVG images are rasterized together with the transformed sheet and
 * share exact edges, so no seams appear at any zoom.
 */
export function StanyTileLayer({
  backdrop,
  tiles,
  failedTiles,
  tileAttempts,
  onTileError,
}: StanyTileLayerProps) {
  const offX = backdrop.xTileMin * 256;
  const offY = backdrop.yTileMin * 256;
  return (
    <svg
      className="stany-map__tiles"
      viewBox={`0 0 ${backdrop.width} ${backdrop.height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      {tiles.map((tile) => {
        if (failedTiles.has(tile.key)) {
          return null;
        }
        const attempt = tileAttempts[tile.key] ?? 0;
        const tileCanvas = 256 * 2 ** (backdrop.zoom - tile.z);
        return (
          <image
            key={`${tile.key}#${attempt}`}
            className="stany-map__tile"
            href={tileAttemptUrl(tile, attempt)}
            x={tile.x * tileCanvas - offX}
            y={tile.y * tileCanvas - offY}
            width={tileCanvas}
            height={tileCanvas}
            preserveAspectRatio="none"
            onLoad={(event) => event.currentTarget.classList.add('is-loaded')}
            onError={() => onTileError(tile.key, attempt, tile.fallbackUrl !== undefined)}
          />
        );
      })}
    </svg>
  );
}
