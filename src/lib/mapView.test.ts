import { describe, expect, it } from 'vitest';
import {
  MAP_VIEW_IDENTITY,
  MAP_ZOOM_MAX,
  MAP_ZOOM_MIN,
  MAP_ZOOM_STEP,
  centerOnContent,
  clampView,
  fitAreaView,
  fitMap,
  formatZoomLabel,
  framePointOnSheet,
  mapTransform,
  panBy,
  wheelZoomFactor,
  zoomAt,
  type MapBounds,
} from './mapView';

/** Desktop 1366×905 frame: the 9:11 sheet fits by height (740.45×905). */
const LANDSCAPE_FRAME = { width: 1366, height: 905 };
const LANDSCAPE_FIT = fitMap(4608, 5632, LANDSCAPE_FRAME.width, LANDSCAPE_FRAME.height);
const LANDSCAPE: MapBounds = {
  frameWidth: LANDSCAPE_FRAME.width,
  frameHeight: LANDSCAPE_FRAME.height,
  contentWidth: LANDSCAPE_FIT.width,
  contentHeight: LANDSCAPE_FIT.height,
};

/** Phone 390×844 frame: the sheet fits by width (390×476.67), centred vertically. */
const PHONE_FRAME = { width: 390, height: 844 };
const PHONE_FIT = fitMap(4608, 5632, PHONE_FRAME.width, PHONE_FRAME.height);
const PHONE: MapBounds = {
  frameWidth: PHONE_FRAME.width,
  frameHeight: PHONE_FRAME.height,
  contentWidth: PHONE_FIT.width,
  contentHeight: PHONE_FIT.height,
};

describe('mapView', () => {
  it('fits the sheet into the frame keeping its aspect ratio', () => {
    expect(LANDSCAPE_FIT.height).toBeCloseTo(905, 6);
    expect(LANDSCAPE_FIT.width / LANDSCAPE_FIT.height).toBeCloseTo(4608 / 5632, 6);
    expect(LANDSCAPE_FIT.width).toBeCloseTo((905 * 4608) / 5632, 6);

    expect(PHONE_FIT.width).toBeCloseTo(390, 6);
    expect(PHONE_FIT.height).toBeCloseTo((390 * 5632) / 4608, 6);
    expect(PHONE_FIT.height).toBeLessThan(PHONE_FRAME.height);

    expect(fitMap(4608, 5632, 0, 800)).toEqual({ width: 0, height: 0, scale: 0 });
    expect(fitMap(4608, 5632, 800, 0)).toEqual({ width: 0, height: 0, scale: 0 });
    expect(fitMap(0, 0, 800, 600)).toEqual({ width: 0, height: 0, scale: 0 });
  });

  it('clamps zoom to the allowed range and centres the sheet at zoom 1', () => {
    expect(clampView({ zoom: 1e6, x: 0, y: 0 }, LANDSCAPE).zoom).toBe(MAP_ZOOM_MAX);
    expect(clampView({ zoom: -2, x: 0, y: 0 }, LANDSCAPE).zoom).toBe(MAP_ZOOM_MIN);
    expect(clampView({ zoom: 1, x: -50, y: 30 }, LANDSCAPE)).toEqual({ zoom: 1, x: 0, y: 0 });
    expect(clampView({ zoom: 0.2, x: -10, y: -10 }, LANDSCAPE)).toEqual({ zoom: 1, x: 0, y: 0 });
  });

  it('keeps a sheet smaller than the frame centred in that dimension', () => {
    // Landscape: at 1.5× the sheet is still narrower than the frame (1110 < 1366).
    expect(clampView({ zoom: 1.5, x: 500, y: 0 }, LANDSCAPE)).toEqual({
      zoom: 1.5,
      x: 0,
      y: 0,
    });
    expect(clampView({ zoom: 1.5, x: -500, y: 400 }, LANDSCAPE).x).toBe(0);

    // Phone: at 1.1× the sheet is still shorter than the frame (524 < 844),
    // so the vertical offset stays centred while x only moves within ±19.5 px.
    const narrow = clampView({ zoom: 1.1, x: 80, y: -80 }, PHONE);
    expect(narrow.zoom).toBe(1.1);
    expect(narrow.x).toBeCloseTo(19.5, 6);
    expect(narrow.y).toBe(0);
  });

  it('prevents a sheet larger than the frame from leaving gaps at its edges', () => {
    const maxX = (LANDSCAPE.contentWidth * 2 - LANDSCAPE.frameWidth) / 2;
    const maxY = (LANDSCAPE.contentHeight * 2 - LANDSCAPE.frameHeight) / 2;
    expect(maxX).toBeCloseTo((2 * 905 * (4608 / 5632) - 1366) / 2, 6);
    expect(clampView({ zoom: 2, x: -9999, y: 10 }, LANDSCAPE)).toEqual({
      zoom: 2,
      x: -maxX,
      y: 10,
    });
    expect(clampView({ zoom: 2, x: 40, y: -9999 }, LANDSCAPE)).toEqual({
      zoom: 2,
      x: 40,
      y: -maxY,
    });
    expect(clampView({ zoom: 2, x: -40, y: -100 }, LANDSCAPE)).toEqual({
      zoom: 2,
      x: -40,
      y: -100,
    });
  });

  it('zooms around the anchor point keeping it fixed', () => {
    const start = { zoom: 2, x: -40, y: -300 };
    const px = 900;
    const py = 300;
    const next = zoomAt(start, 1.5, px, py, LANDSCAPE);
    expect(next.zoom).toBe(3);
    // Sheet point under the anchor before and after zoom.
    const halfW = LANDSCAPE.contentWidth / 2;
    const halfH = LANDSCAPE.contentHeight / 2;
    const contentX = halfW + (px - LANDSCAPE.frameWidth / 2 - start.x) / start.zoom;
    const contentY = halfH + (py - LANDSCAPE.frameHeight / 2 - start.y) / start.zoom;
    expect(LANDSCAPE.frameWidth / 2 + next.x + (contentX - halfW) * next.zoom).toBeCloseTo(px, 6);
    expect(LANDSCAPE.frameHeight / 2 + next.y + (contentY - halfH) * next.zoom).toBeCloseTo(py, 6);
    expect(next).toEqual({
      zoom: 3,
      x: px - LANDSCAPE.frameWidth / 2 - (contentX - halfW) * 3,
      y: py - LANDSCAPE.frameHeight / 2 - (contentY - halfH) * 3,
    });
  });

  it('zooming in from identity around the centre keeps the sheet centred', () => {
    expect(zoomAt(MAP_VIEW_IDENTITY, 1.5, 683, 452.5, LANDSCAPE)).toEqual({
      zoom: 1.5,
      x: 0,
      y: 0,
    });
    const offCentre = zoomAt(MAP_VIEW_IDENTITY, 1.5, 100, 100, LANDSCAPE);
    expect(offCentre.zoom).toBe(1.5);
    // The sheet is still narrower than the landscape frame, so x stays centred.
    expect(offCentre.x).toBe(0);
    expect(offCentre.y).toBeGreaterThan(0);
    expect(offCentre.y).toBeLessThanOrEqual((LANDSCAPE.contentHeight * 1.5 - 905) / 2);
  });

  it('zooms out back to 1 returns to the centred identity bounds', () => {
    const zoomed = zoomAt(MAP_VIEW_IDENTITY, 3, 123, 234, LANDSCAPE);
    const out = zoomAt(zoomed, 1 / 3, 200, 250, LANDSCAPE);
    expect(out.zoom).toBe(1);
    expect(Math.abs(out.x)).toBeLessThan(1e-9);
    expect(Math.abs(out.y)).toBeLessThan(1e-9);
  });

  it('zooms in far enough for street-level tiles and stops at the cap', () => {
    let view = MAP_VIEW_IDENTITY;
    for (let i = 0; i < 11; i += 1) {
      view = zoomAt(view, MAP_ZOOM_STEP, 683, 452.5, LANDSCAPE);
    }
    expect(view.zoom).toBe(2048);
    expect(zoomAt(view, MAP_ZOOM_STEP, 683, 452.5, LANDSCAPE).zoom).toBe(MAP_ZOOM_MAX);
    expect(clampView({ zoom: 1e6, x: 1e9, y: -1e9 }, LANDSCAPE).zoom).toBe(MAP_ZOOM_MAX);

    // Deep zoom still anchors the sheet point under the cursor.
    const deep = { zoom: 512, x: -120000, y: 80000 };
    const px = 420;
    const py = 260;
    const next = zoomAt(deep, 2, px, py, LANDSCAPE);
    expect(next.zoom).toBe(1024);
    const halfW = LANDSCAPE.contentWidth / 2;
    const halfH = LANDSCAPE.contentHeight / 2;
    const contentX = halfW + (px - LANDSCAPE.frameWidth / 2 - deep.x) / deep.zoom;
    const contentY = halfH + (py - LANDSCAPE.frameHeight / 2 - deep.y) / deep.zoom;
    expect(LANDSCAPE.frameWidth / 2 + next.x + (contentX - halfW) * next.zoom).toBeCloseTo(px, 3);
    expect(LANDSCAPE.frameHeight / 2 + next.y + (contentY - halfH) * next.zoom).toBeCloseTo(py, 3);
  });

  it('formats the zoom caption as percent or a compact multiplier', () => {
    expect(formatZoomLabel(1)).toBe('100%');
    expect(formatZoomLabel(1.5)).toBe('150%');
    expect(formatZoomLabel(5)).toBe('500%');
    expect(formatZoomLabel(9.99)).toBe('999%');
    expect(formatZoomLabel(10)).toBe('×10');
    expect(formatZoomLabel(20.5)).toBe('×21');
    expect(formatZoomLabel(2048)).toBe('×2048');
    expect(formatZoomLabel(Number.NaN)).toBe('100%');
    expect(formatZoomLabel(-4)).toBe('100%');
  });

  it('zooming into the empty margin is clamped to the sheet edge', () => {
    // (40, 40) lies left of the landscape sheet, which starts at x≈312.8.
    const next = zoomAt(MAP_VIEW_IDENTITY, 2, 40, 40, LANDSCAPE);
    const maxX = (LANDSCAPE.contentWidth * 2 - LANDSCAPE.frameWidth) / 2;
    const maxY = (LANDSCAPE.contentHeight * 2 - LANDSCAPE.frameHeight) / 2;
    expect(next.zoom).toBe(2);
    expect(next.x).toBeCloseTo(maxX, 6);
    expect(next.y).toBeGreaterThan(0);
    expect(next.y).toBeLessThanOrEqual(maxY);
  });

  it('tells whether a frame-local point is on the visible sheet', () => {
    // Landscape sheet at zoom 1 spans x 312.8–1053.2, y 0–905.
    expect(framePointOnSheet(683, 452, MAP_VIEW_IDENTITY, LANDSCAPE)).toBe(true);
    expect(framePointOnSheet(100, 452, MAP_VIEW_IDENTITY, LANDSCAPE)).toBe(false);
    expect(framePointOnSheet(683, 950, MAP_VIEW_IDENTITY, LANDSCAPE)).toBe(false);
    // When zoomed and panned, the sheet grows around its shifted centre.
    expect(framePointOnSheet(100, 452, { zoom: 2, x: 0, y: 0 }, LANDSCAPE)).toBe(true);
    const maxY = (LANDSCAPE.contentHeight * 2 - LANDSCAPE.frameHeight) / 2;
    expect(framePointOnSheet(683, 950, { zoom: 2, x: 0, y: maxY }, LANDSCAPE)).toBe(true);
    expect(framePointOnSheet(683, 950, { zoom: 2, x: 0, y: -maxY }, LANDSCAPE)).toBe(false);
    expect(
      framePointOnSheet(
        10,
        10,
        MAP_VIEW_IDENTITY,
        { frameWidth: 0, frameHeight: 0, contentWidth: 0, contentHeight: 0 },
      ),
    ).toBe(false);
  });

  it('pans within bounds and never beyond', () => {
    const maxX = (LANDSCAPE.contentWidth * 3 - LANDSCAPE.frameWidth) / 2;
    const maxY = (LANDSCAPE.contentHeight * 3 - LANDSCAPE.frameHeight) / 2;
    const start = { zoom: 3, x: -100, y: -100 };
    expect(panBy(start, 30, -20, LANDSCAPE)).toEqual({ zoom: 3, x: -70, y: -120 });
    expect(panBy(start, 99999, 99999, LANDSCAPE)).toEqual({ zoom: 3, x: maxX, y: maxY });
    expect(panBy(start, -99999, -99999, LANDSCAPE)).toEqual({ zoom: 3, x: -maxX, y: -maxY });
    // At zoom 1 the sheet is fitted, so panning does nothing.
    expect(panBy(MAP_VIEW_IDENTITY, 120, -80, LANDSCAPE)).toEqual(MAP_VIEW_IDENTITY);
  });

  it('pans vertically on a phone when zoomed in', () => {
    // At 2× the phone sheet is 780×953.3 in a 390×844 frame.
    const maxY = (PHONE.contentHeight * 2 - PHONE_FRAME.height) / 2;
    expect(maxY).toBeGreaterThan(0);
    expect(panBy({ zoom: 2, x: 0, y: 0 }, 100, -1e6, PHONE)).toEqual({
      zoom: 2,
      x: 100,
      y: -maxY,
    });
    expect(panBy({ zoom: 2, x: 0, y: 0 }, -1e6, 10, PHONE)).toEqual({
      zoom: 2,
      x: -((PHONE.contentWidth * 2 - PHONE_FRAME.width) / 2),
      y: 10,
    });
    // At 1.5× the sheet is shorter than the phone frame, so y stays centred.
    expect(panBy({ zoom: 1.5, x: 0, y: 0 }, 50, 100, PHONE)).toEqual({
      zoom: 1.5,
      x: 50,
      y: 0,
    });
  });

  it('wheel zoom factor grows on negative delta and caps runaway events', () => {
    expect(wheelZoomFactor(0)).toBe(1);
    expect(wheelZoomFactor(-100)).toBeGreaterThan(1);
    expect(wheelZoomFactor(100)).toBeLessThan(1);
    expect(wheelZoomFactor(-1e9)).toBe(2);
    expect(wheelZoomFactor(1e9)).toBe(0.5);
    expect(wheelZoomFactor(Number.NaN)).toBe(1);
  });

  it('centres content at the current zoom and respects clamping', () => {
    const halfW = LANDSCAPE.contentWidth / 2;
    const halfH = LANDSCAPE.contentHeight / 2;
    expect(centerOnContent({ zoom: 2, x: 0, y: 0 }, halfW, halfH, LANDSCAPE)).toEqual({
      zoom: 2,
      x: 0,
      y: 0,
    });
    const bottomRight = centerOnContent({ zoom: 3, x: 0, y: 0 }, 10, 20, LANDSCAPE);
    expect(bottomRight).toEqual({
      zoom: 3,
      x: (LANDSCAPE.contentWidth * 3 - LANDSCAPE.frameWidth) / 2,
      y: (LANDSCAPE.contentHeight * 3 - LANDSCAPE.frameHeight) / 2,
    });
  });

  it('builds a CSS transform string', () => {
    expect(mapTransform({ zoom: 2, x: -30, y: -40 })).toBe('translate3d(-30px, -40px, 0) scale(2)');
  });

  it('caps zoom at bounds.maxZoom in clampView and zoomAt', () => {
    const limited: MapBounds = { ...LANDSCAPE, maxZoom: 4 };
    expect(clampView({ zoom: 10, x: 0, y: 0 }, limited).zoom).toBe(4);
    expect(clampView({ zoom: 0.2, x: 0, y: 0 }, limited).zoom).toBe(1);
    expect(clampView({ zoom: 10, x: 0, y: 0 }, LANDSCAPE).zoom).toBe(10);
    expect(clampView({ zoom: 5000, x: 0, y: 0 }, LANDSCAPE).zoom).toBe(2048);
    const small: MapBounds = {
      frameWidth: 400,
      frameHeight: 400,
      contentWidth: 1000,
      contentHeight: 1000,
      maxZoom: 4,
    };
    expect(zoomAt({ zoom: 3, x: 0, y: 0 }, 2, 200, 200, small).zoom).toBe(4);
    const cappedOne: MapBounds = { ...small, maxZoom: 1 };
    const one = zoomAt({ zoom: 1, x: 0, y: 0 }, 2, 200, 200, cappedOne);
    expect(one).toEqual({ zoom: 1, x: 0, y: 0 });
  });

  it('clamps panning to the bounds.area rectangle', () => {
    const areaBounds: MapBounds = {
      frameWidth: 400,
      frameHeight: 400,
      contentWidth: 1000,
      contentHeight: 1000,
      area: { x: 200, y: 200, width: 600, height: 600 },
    };
    expect(clampView({ zoom: 2, x: 10000, y: 0 }, areaBounds).x).toBe(400);
    expect(clampView({ zoom: 2, x: -10000, y: 0 }, areaBounds).x).toBe(-400);
    expect(clampView({ zoom: 2, x: 0, y: 99999 }, areaBounds).y).toBe(400);
    expect(clampView({ zoom: 1, x: 10000, y: -10000 }, areaBounds)).toEqual({
      zoom: 1,
      x: 100,
      y: -100,
    });
    const wideFrame: MapBounds = {
      frameWidth: 1000,
      frameHeight: 1000,
      contentWidth: 1000,
      contentHeight: 1000,
      area: { x: 200, y: 200, width: 600, height: 600 },
    };
    expect(clampView({ zoom: 1, x: 50, y: -50 }, wideFrame)).toEqual({ zoom: 1, x: 0, y: 0 });
    const areaCenterOnContent = centerOnContent(
      { zoom: 2, x: 0, y: 0 },
      100,
      100,
      areaBounds,
    );
    expect(areaCenterOnContent).toEqual({ zoom: 2, x: 400, y: 400 });
  });

  it('fits the area rectangle into the frame with fitAreaView', () => {
    const fitBase: MapBounds = {
      frameWidth: 400,
      frameHeight: 400,
      contentWidth: 1000,
      contentHeight: 1000,
      area: { x: 100, y: 100, width: 200, height: 200 },
    };
    expect(fitAreaView(fitBase)).toEqual({ zoom: 2, x: 600, y: 600 });
    expect(fitAreaView({ ...fitBase, maxZoom: 1.5 })).toEqual({ zoom: 1.5, x: 450, y: 450 });
    const wideArea: MapBounds = {
      ...fitBase,
      area: { x: 100, y: 100, width: 400, height: 200 },
    };
    expect(fitAreaView(wideArea)).toEqual({ zoom: 1, x: 200, y: 300 });
    const noArea: MapBounds = {
      frameWidth: 400,
      frameHeight: 400,
      contentWidth: 1000,
      contentHeight: 1000,
    };
    expect(fitAreaView(noArea)).toEqual({ zoom: 1, x: 0, y: 0 });
    const emptyFrame: MapBounds = {
      frameWidth: 0,
      frameHeight: 0,
      contentWidth: 1000,
      contentHeight: 1000,
      area: { x: 0, y: 0, width: 100, height: 100 },
    };
    expect(fitAreaView(emptyFrame)).toEqual({ zoom: 1, x: 0, y: 0 });
  });

  it('handles zero-size frames safely', () => {
    const empty: MapBounds = {
      frameWidth: 0,
      frameHeight: 0,
      contentWidth: 0,
      contentHeight: 0,
    };
    expect(clampView({ zoom: 2, x: -10, y: -10 }, empty)).toEqual({ zoom: 2, x: 0, y: 0 });
    expect(centerOnContent({ zoom: 2, x: -10, y: -10 }, 100, 100, empty)).toEqual({
      zoom: 2,
      x: 0,
      y: 0,
    });
    expect(panBy({ zoom: 2, x: 5, y: 5 }, 10, 10, empty)).toEqual({ zoom: 2, x: 0, y: 0 });
  });
});
