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
});
