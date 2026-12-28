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

  it('shows the Verkholatyrskaya division title for its boundaries', () => {
    const html = render({ ...DASHED, group: 'verkhoolatyrskaya', color: '#1f7a8a' });
    expect(html).toContain('Верхолатырская мордва (№ 33*–49, 49а, 49а*)');
  });

  it('shows the Verkhosurskaya division title for its boundaries', () => {
    const html = render({ ...DASHED, group: 'verkhosurskaya', color: '#b23a48' });
    expect(html).toContain('Верхосурская мордва (№ 50–110)');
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

  it('omits the common bortnye uhozhya section when the boundary has no common quotes', () => {
    const html = render(DASHED);
    expect(html).not.toContain('Общие бортные ухожья');
    expect(html).not.toContain('stany-shared-quotes');
    expect(html).not.toContain('stany-shared__terms');
  });

  it('shows the common bortnye uhozhya terms and quotes between the anchors and the note', () => {
    const html = render({
      ...DASHED,
      common: {
        quotes: [
          {
            entry: '№ 159',
            pages: 'с. 317',
            label: 'Караводнер',
            quote: 'Другая Тепаевская ж вотчина Караводнер с нижневскою мордвою…',
            note: 'Общее ухожье Сыресей и Напольного.',
          },
          {
            entry: '№ 167',
            pages: 'с. 324',
            label: 'Ухожья д. Нижней',
            quote: '…да сыресевского поля по правой ж стороне до Евлея…',
            note: 'Сыреси — соседний ориентир межи.',
          },
          {
            entry: '№ 168',
            pages: 'с. 324–325',
            label: 'Коршанская ухожей',
            quote: '…деревни Сыревы мордва Кечата Булатов з братьею…',
            note: 'Сыресевцы — судеревщики Коршанской.',
          },
        ],
      },
    });
    expect(html).toContain('Общие бортные ухожья');
    expect(html).toContain(
      'Судеревщики — совладельцы одного бортного ухожья: доли, оброк, знамёна. ' +
        'Сумещики — соседи по меже.',
    );
    expect(html).toContain('stany-shared-quotes');
    expect(html).toContain('№ 159 · с. 317');
    expect(html).toContain('Караводнер');
    expect(html).toContain('«Другая Тепаевская ж вотчина Караводнер с нижневскою мордвою…»');
    expect(html).toContain('Общее ухожье Сыресей и Напольного.');
    expect(html).toContain('№ 167 · с. 324');
    expect(html).toContain('Ухожья д. Нижней');
    expect(html).toContain('«…да сыресевского поля по правой ж стороне до Евлея…»');
    expect(html).toContain('№ 168 · с. 324–325');
    expect(html).toContain('Коршанская ухожей');
    expect(html).toContain('«…деревни Сыревы мордва Кечата Булатов з братьею…»');
    const anchorsAt = html.indexOf('stany-boundary__anchors');
    const commonAt = html.indexOf('Общие бортные ухожья');
    const noteAt = html.indexOf('stany-boundary__note');
    expect(anchorsAt).toBeGreaterThan(-1);
    expect(commonAt).toBeGreaterThan(anchorsAt);
    expect(noteAt).toBeGreaterThan(commonAt);
  });
});
