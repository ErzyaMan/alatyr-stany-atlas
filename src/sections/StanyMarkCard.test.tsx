import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { StanyMark } from '../types';
import { StanyMarkCard } from './StanyMarkCard';

const MARK: StanyMark = {
  id: 'mark-ryndino-1624',
  revision: 'r1624',
  kind: 'village',
  color: '#34508a',
  title: 'Рындино',
  modern: 'Рындино (Порецкий район)',
  status: 'probable',
  lat: 55.0798,
  lon: 46.3105,
  book: 'Книга 1. Татарские поместные земли',
  bookStan: 'Стан Пьянской',
  entries: ['№ 42'],
  pages: 'с. 62–65',
  quote: 'Деревня Рындино, что было в поместье…',
  bortnye: 'Своих бортных ухожьев у Рындина нет: в книге 3 — только судеревщики (№ 160–162).',
  note: 'Метка вынесена отдельным слоем.',
  source: 'Издание 2017 г.: кн. 1, № 42; OSM.',
  disclaimer:
    'Привязка к современному селу по OSM — предположительная; ' +
    'не архивная межа, контур и площадь не определяются.',
};

function render(mark: StanyMark): string {
  return renderToStaticMarkup(<StanyMarkCard mark={mark} onClose={() => {}} />);
}

describe('StanyMarkCard', () => {
  it('shows the source, bortnye answer, quote and the no-contour disclaimer', () => {
    const html = render(MARK);
    expect(html).toContain('stany-mark-card');
    expect(html).toContain('data-kind="village"');
    expect(html).toContain('--stany-mark-color:#34508a');
    expect(html).toContain('Рындино');
    expect(html).toContain('№ 42');
    expect(html).toContain('с. 62–65');
    expect(html).toContain('Рындино (Порецкий район)');
    expect(html).toContain('предположительно');
    expect(html).toContain('Книга 1. Татарские поместные земли');
    expect(html).toContain('Стан Пьянской');
    expect(html).toContain('Деревня Рындино, что было в поместье');
    expect(html).toContain('Бортные ухожья');
    expect(html).toContain('Своих бортных ухожьев у Рындина нет');
    expect(html).toContain('Метка вынесена отдельным слоем.');
    expect(html).toContain('Издание 2017 г.: кн. 1, № 42; OSM.');
    expect(html).toContain(
      'Привязка к современному селу по OSM — предположительная; ' +
        'не архивная межа, контур и площадь не определяются.',
    );
    expect(html).not.toContain('км²');
    expect(html).not.toContain('stany-boundary__anchors');
    expect(html).not.toContain('stany-boundary__geometry');
    expect(html).not.toContain('Опора');
  });

  it('renders the quote as a blockquote and offers an accessible close button', () => {
    const html = render(MARK);
    expect(html).toMatch(/<blockquote[^>]*stany-mark__quote/);
    expect(html).toContain('«Деревня Рындино, что было в поместье…»');
    expect(html).toContain('aria-label="Закрыть карточку метки"');
  });
});
