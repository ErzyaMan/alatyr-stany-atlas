import type { CSSProperties } from 'react';
import type { StanyMark } from '../types';
import { STANY_SHARED_TERMS, STANY_STATUS_LABELS } from '../lib/stanyMap';
import { StanyQuoteList } from './StanyQuoteList';

export interface StanyMarkCardProps {
  mark: StanyMark;
  onClose: () => void;
}

/** Card of a 1624-26 point mark: a village known from the books but without a village record. */
export function StanyMarkCard({ mark, onClose }: StanyMarkCardProps) {
  const colorStyle = { '--stany-mark-color': mark.color } as CSSProperties;
  return (
    <section
      className="stany-card stany-mark-card"
      style={colorStyle}
      data-kind={mark.kind}
      aria-label="Метка деревни"
      aria-live="polite"
    >
      <div className="stany-card__top">
        <p className="stany-card__kicker">Метка · {STANY_STATUS_LABELS[mark.status]}</p>
        <button
          type="button"
          className="stany-card__close"
          aria-label="Закрыть карточку метки"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <h3 className="stany-card__name">{mark.title}</h3>
      <p className="stany-mark__meta">
        {mark.entries.join(' · ')} · {mark.pages}
      </p>
      <p className="stany-mark__modern">Совр.: {mark.modern}</p>
      <p className="stany-mark__book">
        {mark.book} · «{mark.bookStan}»
      </p>
      <blockquote className="stany-mark__quote">«{mark.quote}»</blockquote>
      <h4 className="stany-boundary__subhead">Бортные ухожья</h4>
      <p className="stany-mark__bortnye">{mark.bortnye}</p>
      {mark.quotes.length > 0 && (
        <>
          <h4 className="stany-boundary__subhead">Судеревщики и межи</h4>
          <p className="stany-shared__terms">{STANY_SHARED_TERMS}</p>
          <StanyQuoteList quotes={mark.quotes} />
        </>
      )}
      <p className="stany-mark__note">{mark.note}</p>
      <p className="stany-mark__source">{mark.source}</p>
      <p className="stany-mark__disclaimer">{mark.disclaimer}</p>
    </section>
  );
}

export default StanyMarkCard;
