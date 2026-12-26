import type { StanyBoundary } from '../types';

export interface StanyBoundaryCardProps {
  boundary: StanyBoundary;
  onClose: () => void;
}

/** Sticky card of a reconstructed 1624-26 land-survey boundary (межа). */
export function StanyBoundaryCard({ boundary, onClose }: StanyBoundaryCardProps) {
  return (
    <section
      className="stany-card stany-boundary-card"
      aria-label="Межа деревни"
      aria-live="polite"
    >
      <div className="stany-card__top">
        <p className="stany-card__kicker">Межа · реконструкция</p>
        <button
          type="button"
          className="stany-card__close"
          aria-label="Закрыть карточку межи"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <h3 className="stany-card__name">{boundary.title}</h3>
      <p className="stany-boundary__meta">
        {boundary.entries.join(' · ')} · {boundary.pages}
      </p>
      <blockquote className="stany-boundary__quote">«{boundary.quote}»</blockquote>
      <p className="stany-boundary__confidence">Уверенность: {boundary.confidence}</p>
      <h4 className="stany-boundary__subhead">Опора</h4>
      <dl className="stany-boundary__anchors">
        {boundary.anchors.map((anchor, index) => (
          <div className="stany-card__fact" key={`${anchor.name}-${index}`}>
            <dt>{anchor.name}</dt>
            <dd>{anchor.modern}</dd>
          </div>
        ))}
      </dl>
      <p className="stany-boundary__note">{boundary.note}</p>
      <p className="stany-boundary__disclaimer">
        Реконструкция по словесному описанию, не архивная межа
      </p>
    </section>
  );
}

export default StanyBoundaryCard;
