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
  quotes: [],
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

  it('omits the sudelevshchiki section when the mark has no source quotes', () => {
    const html = render(MARK);
    expect(html).not.toContain('Судеревщики и межи');
    expect(html).not.toContain('stany-shared-quotes');
    expect(html).not.toContain('stany-shared__terms');
  });

  it('shows the sudelevshchiki terms and source quotes with labels, texts and notes', () => {
    const html = render({
      ...MARK,
      quotes: [
        {
          entry: '№ 160',
          pages: 'с. 317–318',
          label: 'Рындинские мурзы в судеревщиках Бошацкой ухожей',
          quote: 'А судеревщики в той вотчине… рындинские Енай мурза Тарханов з братьею…',
          note: 'Рындинские мурзы — судеревщики чужой вотчины.',
        },
        {
          entry: '№ 167',
          pages: 'с. 324',
          label: 'Рындино — ориентир межи',
          quote: '…а от Евлея до деревни Рындины…',
          note: 'Рындино названо только как ориентир межи.',
        },
      ],
    });
    expect(html).toContain('Судеревщики и межи');
    expect(html).toContain(
      'Судеревщики — совладельцы одного бортного ухожья: доли, оброк, знамёна. ' +
        'Сумещики — соседи по меже.',
    );
    expect(html).toContain('stany-shared-quotes');
    expect(html).toContain('stany-shared-quote');
    expect(html).toContain('№ 160 · с. 317–318');
    expect(html).toContain('Рындинские мурзы в судеревщиках Бошацкой ухожей');
    expect(html).toContain('«А судеревщики в той вотчине… рындинские Енай мурза Тарханов з братьею…»');
    expect(html).toContain('Рындинские мурзы — судеревщики чужой вотчины.');
    expect(html).toContain('№ 167 · с. 324');
    expect(html).toContain('Рындино — ориентир межи');
    expect(html).toContain('«…а от Евлея до деревни Рындины…»');
  });
});
