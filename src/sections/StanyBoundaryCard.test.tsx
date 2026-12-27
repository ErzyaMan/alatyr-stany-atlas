import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { StanyBoundary } from '../types';
import { StanyBoundaryCard } from './StanyBoundaryCard';

const DASHED: StanyBoundary = {
  id: 'test-dashed',
  revision: 'r1624',
  stan: 'nizsursky',
  group: 'verkhopyanskaya',
  color: '#8a2f6b',
  title: 'Тестовая',
  entries: ['№ 1'],
  pages: 'с. 117–118',
  villageNames: ['Тестовая'],
  quote: 'А межа деревни Тестовой…',
  confidence: 'средняя',
  geometry: 'dashed',
  anchors: [{ name: 'Уноровлея (Норовлея)', modern: 'Норелей', lat: 55.0031, lon: 46.2157 }],
  hydronyms: [
    { old: 'Уноровлея', modern: 'Норелей', status: 'опознан', source: 'ПГМ 1805/1809' },
    { old: 'Дерлея', modern: 'не опознан', status: 'не опознан', source: 'издание 2017 г.' },
  ],
  polygons: [[[46.18, 55.07], [46.23, 55.07], [46.23, 55.01]]],
  note: 'Условный контур.',
};

const NO_CONTOUR: StanyBoundary = {
  ...DASHED,
  id: 'test-none',
  title: 'Без контура',
  group: 'verkhopyanskaya',
  geometry: 'none',
  anchors: [],
  polygons: [],
  note: 'Опорные гидронимы не опознаны; контур не строится.',
};

function render(boundary: StanyBoundary): string {
  return renderToStaticMarkup(<StanyBoundaryCard boundary={boundary} onClose={() => {}} />);
}

describe('StanyBoundaryCard', () => {
  it('shows the division, conditional contour status and the hydronym chain', () => {
    const html = render(DASHED);
    expect(html).toContain('data-geometry="dashed"');
    expect(html).toContain('Верхопьянская мордва (№ 1–33, 32*)');
    expect(html).toContain('Условный пунктир');
    expect(html).toContain('Уноровлея');
    expect(html).toContain('Норелей');
    expect(html).toContain('опознан');
    expect(html).toContain('Дерлея');
    expect(html).toContain('не опознан');
    expect(html).toContain('издание 2017 г.');
    expect(html).toContain('Опора');
    expect(html).toContain('stany-boundary__anchors');
    expect(html).toContain('Реконструкция по словесному описанию, не архивная межа');
  });

  it('keeps the card for records without a contour and explains why it is not drawn', () => {
    const html = render(NO_CONTOUR);
    expect(html).toContain('data-geometry="none"');
    expect(html).toContain('Без контура');
    expect(html).toContain('не строится');
    expect(html).toContain('stany-boundary__no-anchors');
    expect(html).not.toContain('stany-boundary__anchors');
    expect(html).toContain('Уноровлея');
    expect(html).toContain('А межа деревни Тестовой');
    expect(html).toContain('Реконструкция по словесному описанию, не архивная межа');
  });

  it('shows the solid status for solid contours', () => {
    const html = render({ ...DASHED, geometry: 'solid' });
    expect(html).toContain('data-geometry="solid"');
    expect(html).toContain('Сплошной контур');
  });
});
