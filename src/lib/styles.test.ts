import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const INV = 'var(--stany-inv-zoom, 1)';

function block(selectorWithBrace: string): string {
  const idx = css.indexOf(selectorWithBrace);
  if (idx < 0) {
    throw new Error(`rule not found: ${selectorWithBrace}`);
  }
  const open = css.indexOf('{', idx);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

// The map zoom is a CSS scale() on the viewport, which scales strokes even
// with vector-effect: non-scaling-stroke. Strokes must divide by the zoom.
describe('zoom-compensated SVG strokes', () => {
  it('keeps stan borders at a constant on-screen width', () => {
    const border = block('.stany-border {');
    expect(border).toContain(`stroke-width: calc(1.5px * ${INV})`);
    expect(border).not.toMatch(/stroke-width:\s*\d/);
    expect(block('.stany-border.is-selected {')).toContain(`stroke-width: calc(2.4px * ${INV})`);
  });

  it('keeps the boundary line and its dashes constant', () => {
    const line = block('.stany-boundary__line {');
    expect(line).toContain(`stroke-width: calc(2px * ${INV})`);
    expect(line).toContain(`stroke-dasharray: calc(7px * ${INV}) calc(4px * ${INV})`);
    expect(line).not.toMatch(/stroke-width:\s*\d/);
    expect(line).not.toMatch(/stroke-dasharray:\s*\d/);
  });

  it('colours mezhii from the boundary colour variable and supports solid lines', () => {
    const line = block('.stany-boundary__line {');
    expect(line).toContain('stroke: var(--stany-mezh-color, #8a2f6b);');
    expect(block('.stany-boundary__fill {')).toContain(
      'fill: var(--stany-mezh-color, #8a2f6b);',
    );
    expect(block('.stany-boundary-group.is-solid .stany-boundary__line {')).toContain(
      'stroke-dasharray: none;',
    );
  });

  it('styles the mezhii list and the hydronym chain', () => {
    expect(block('.stany-mezhii-list {')).toContain('border: 1px solid var(--border);');
    expect(block('.stany-mezhii-chip {')).toContain('width: 100%;');
    expect(block('.stany-boundary__hydronyms {')).toContain('list-style: none;');
    expect(block('.stany-boundary__geometry {')).toContain('font-size: 12px;');
  });

  it('styles the bortnye toggle, list, card and disclaimer', () => {
    expect(block('.stany-bortnye-toggle {')).toContain('border-radius: 999px;');
    expect(block('.stany-bortnye-toggle.is-on {')).toContain('#8a5a2b');
    expect(block('.stany-bortnye-list {')).toContain('border: 1px solid var(--border);');
    expect(block('.stany-bortnye-chip {')).toContain('width: 100%;');
    expect(block('.stany-bortny__quote {')).toContain(
      'border-left: 3px solid var(--stany-bortny-color, #8a5a2b);',
    );
    expect(block('.stany-bortny__hydronyms {')).toContain('list-style: none;');
    expect(block('.stany-bortny__disclaimer {')).toContain('#8a5a2b');
  });

  it('styles the marks toggle, list, card, marker and disclaimer', () => {
    expect(block('.stany-marks-toggle {')).toContain('border-radius: 999px;');
    expect(block('.stany-marks-toggle.is-on {')).toContain('#34508a');
    expect(block('.stany-marks-list {')).toContain('border: 1px solid var(--border);');
    expect(block('.stany-mark-chip {')).toContain('width: 100%;');
    expect(block('.stany-mark__quote {')).toContain(
      'border-left: 3px solid var(--stany-mark-color, #34508a);',
    );
    expect(block('.stany-mark__disclaimer {')).toContain('#34508a');
    expect(block('.stany-mark__shape {')).toContain(`stroke-width: calc(1.5px * ${INV})`);
    expect(block('.stany-mark__hit {')).toContain('fill: transparent;');
  });

  it('keeps hover and focus boundary widths constant', () => {
    expect(block('.stany-boundary-group.is-selected .stany-boundary__line {')).toContain(
      `stroke-width: calc(3px * ${INV})`,
    );
    expect(block('.stany-boundary-group:focus-visible .stany-boundary__line {')).toContain(
      `stroke-width: calc(4px * ${INV})`,
    );
  });

  it('keeps the invisible boundary hit area a constant on-screen width', () => {
    expect(block('.stany-boundary__hit {')).toContain(`stroke-width: calc(24px * ${INV})`);
  });

  it('styles the shared uhozhya toggle, list, chip, hatch, dashed contour and cards', () => {
    expect(block('.stany-shared-toggle {')).toContain('border-radius: 999px;');
    expect(block('.stany-shared-toggle.is-on {')).toContain('#6a4fc8');
    expect(block('.stany-shared-list {')).toContain('border: 1px solid var(--border);');
    expect(block('.stany-shared-chip {')).toContain('width: 100%;');
    expect(block('.stany-shared-card {')).toContain('--stany-shared-color: #6a4fc8;');
    const fill = block('.stany-shared__fill {');
    expect(fill).toContain('fill: rgba(106, 79, 200, 0.1);');
    expect(fill).toContain('fill: url(#stany-shared-hatch);');
    const line = block('.stany-shared__line {');
    expect(line).toContain('stroke: var(--stany-shared-color, #6a4fc8);');
    expect(line).toContain(`stroke-width: calc(2px * ${INV})`);
    expect(line).toContain(`stroke-dasharray: calc(7px * ${INV}) calc(4px * ${INV})`);
    expect(line).not.toMatch(/stroke-width:\s*\d/);
    expect(line).not.toMatch(/stroke-dasharray:\s*\d/);
    expect(block('.stany-shared__hit {')).toContain(`stroke-width: calc(24px * ${INV})`);
    expect(block('.stany-shared__quote {')).toContain(
      'border-left: 3px solid var(--stany-shared-color, #6a4fc8);',
    );
    expect(block('.stany-shared__disclaimer {')).toContain('#6a4fc8');
    expect(block('.stany-shared-group.is-selected .stany-shared__line {')).toContain(
      `stroke-width: calc(3px * ${INV})`,
    );
    expect(block('.stany-shared-group:focus-visible .stany-shared__line {')).toContain(
      `stroke-width: calc(4px * ${INV})`,
    );
  });

  it('renders the tile layer as an SVG canvas-sized image field', () => {
    const tiles = block('.stany-map__tiles {');
    expect(tiles).toContain('position: absolute;');
    expect(tiles).toContain('width: 100%;');
    expect(tiles).toContain('height: 100%;');
    expect(tiles).toContain('overflow: hidden;');
    expect(block('.stany-map__tile {')).not.toContain('position: absolute');
  });

  it('keeps the uyezd border, fill and hit area zoom-compensated', () => {
    const line = block('.stany-uyezd__line {');
    expect(line).toContain(`stroke-width: calc(2.6px * ${INV})`);
    expect(line).toContain(
      `stroke-dasharray: calc(10px * ${INV}) calc(5px * ${INV}) calc(2.5px * ${INV}) calc(5px * ${INV})`,
    );
    expect(line).not.toMatch(/stroke-width:\s*\d/);
    expect(line).not.toMatch(/stroke-dasharray:\s*\d/);
    expect(block('.stany-uyezd__fill {')).toContain(`fill-opacity: calc(0.06 * ${INV})`);
    expect(block('.stany-uyezd__hit {')).toContain(`stroke-width: calc(24px * ${INV})`);
    expect(block('.stany-uyezd-group:hover .stany-uyezd__fill,')).toContain(
      `fill-opacity: calc(0.1 * ${INV})`,
    );
    expect(block('.stany-uyezd-group.is-selected .stany-uyezd__fill {')).toContain(
      `fill-opacity: calc(0.1 * ${INV})`,
    );
    expect(block('.stany-uyezd-group.is-selected .stany-uyezd__line {')).toContain(
      `stroke-width: calc(3.4px * ${INV})`,
    );
    expect(block('.stany-uyezd-group:focus-visible .stany-uyezd__fill {')).toContain(
      `fill-opacity: calc(0.12 * ${INV})`,
    );
    expect(block('.stany-uyezd-group:focus-visible .stany-uyezd__line {')).toContain(
      `stroke-width: calc(4px * ${INV})`,
    );
  });
});
