import { describe, expect, it } from 'vitest';
import {
  MAP_VIEW_IDENTITY,
  MAP_ZOOM_MAX,
  MAP_ZOOM_MIN,
  centerOnContent,
  clampView,
  mapTransform,
  panBy,
  wheelZoomFactor,
  zoomAt,
} from './mapView';

const W = 400;
const H = 500;

describe('mapView', () => {
  it('resets translations at zoom 1', () => {
    expect(clampView({ zoom: 1, x: -50, y: 30 }, W, H)).toEqual({ zoom: 1, x: 0, y: 0 });
    expect(clampView({ zoom: 0.2, x: -10, y: -10 }, W, H)).toEqual({ zoom: 1, x: 0, y: 0 });
  });

  it('clamps zoom to the allowed range', () => {
    expect(clampView({ zoom: 99, x: 0, y: 0 }, W, H).zoom).toBe(MAP_ZOOM_MAX);
    expect(clampView({ zoom: -2, x: 0, y: 0 }, W, H).zoom).toBe(MAP_ZOOM_MIN);
  });

  it('keeps the scaled map covering the whole frame', () => {
    expect(clampView({ zoom: 2, x: -999, y: 10 }, W, H)).toEqual({ zoom: 2, x: -400, y: 0 });
    expect(clampView({ zoom: 2, x: 40, y: -999 }, W, H)).toEqual({ zoom: 2, x: 0, y: -500 });
    expect(clampView({ zoom: 2, x: -100, y: -150 }, W, H)).toEqual({ zoom: 2, x: -100, y: -150 });
  });

  it('zooms around the anchor point keeping it fixed', () => {
    const start = { zoom: 2, x: -100, y: -50 };
    const px = 250;
    const py = 300;
    const next = zoomAt(start, 1.5, px, py, W, H);
    expect(next.zoom).toBe(3);
    // Content point under the anchor before zoom.
    const contentX = (px - start.x) / start.zoom;
    const contentY = (py - start.y) / start.zoom;
    expect(next.x + contentX * next.zoom).toBeCloseTo(px, 6);
    expect(next.y + contentY * next.zoom).toBeCloseTo(py, 6);
  });

  it('zooming in from identity around an off-center point shifts and stays clamped', () => {
    const next = zoomAt(MAP_VIEW_IDENTITY, 2, 100, 100, W, H);
    expect(next.zoom).toBe(2);
    expect(next.x).toBe(-100);
    expect(next.y).toBe(-100);
    expect(next.x).toBeLessThanOrEqual(0);
    expect(next.y).toBeLessThanOrEqual(0);
    // Top-left anchor on identity stays pinned at 0,0.
    expect(zoomAt(MAP_VIEW_IDENTITY, 2, 0, 0, W, H)).toEqual({ zoom: 2, x: 0, y: 0 });
  });

  it('zooming out back to 1 returns to identity bounds', () => {
    const zoomed = zoomAt(MAP_VIEW_IDENTITY, 3, 123, 234, W, H);
    const out = zoomAt(zoomed, 1 / 3, 200, 250, W, H);
    expect(out.zoom).toBe(1);
    expect(Math.abs(out.x)).toBeLessThan(1e-9);
    expect(Math.abs(out.y)).toBeLessThan(1e-9);
  });

  it('pans within bounds and never beyond', () => {
    const start = { zoom: 2, x: -100, y: -100 };
    expect(panBy(start, 30, -20, W, H)).toEqual({ zoom: 2, x: -70, y: -120 });
    expect(panBy(start, 999, 999, W, H)).toEqual({ zoom: 2, x: 0, y: 0 });
    expect(panBy(start, -999, -999, W, H)).toEqual({ zoom: 2, x: -400, y: -500 });
  });

  it('wheel zoom factor grows on negative delta and caps runaway events', () => {
    expect(wheelZoomFactor(0)).toBe(1);
    expect(wheelZoomFactor(-100)).toBeGreaterThan(1);
    expect(wheelZoomFactor(100)).toBeLessThan(1);
    expect(wheelZoomFactor(-1e9)).toBe(2);
    expect(wheelZoomFactor(1e9)).toBe(0.5);
    expect(wheelZoomFactor(Number.NaN)).toBe(1);
  });

  it('centers content at the current zoom and respects clamping', () => {
    const centered = centerOnContent({ zoom: 2, x: 0, y: 0 }, 200, 250, W, H);
    expect(centered).toEqual({ zoom: 2, x: -200, y: -250 });
    const nearCorner = centerOnContent({ zoom: 3, x: -500, y: -600 }, 10, 20, W, H);
    expect(nearCorner.x).toBeLessThanOrEqual(0);
    expect(nearCorner.y).toBeLessThanOrEqual(0);
    expect(nearCorner.x).toBeGreaterThanOrEqual(W - W * 3);
    expect(nearCorner.y).toBeGreaterThanOrEqual(H - H * 3);
  });

  it('builds a CSS transform string', () => {
    expect(mapTransform({ zoom: 2, x: -30, y: -40 })).toBe('translate3d(-30px, -40px, 0) scale(2)');
  });

  it('handles zero-size frames safely', () => {
    expect(clampView({ zoom: 2, x: -10, y: -10 }, 0, 0)).toEqual({ zoom: 2, x: 0, y: 0 });
    expect(centerOnContent({ zoom: 2, x: -10, y: -10 }, 100, 100, 0, 0)).toEqual({ zoom: 2, x: 0, y: 0 });
  });
});
