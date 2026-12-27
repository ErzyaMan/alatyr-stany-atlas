import type { StanyUyezd } from '../types';
import { formatAreaKm2 } from '../lib/stanyMap';

export interface StanyUyezdCardProps {
  uyezd: StanyUyezd;
  onClose: () => void;
}

/** Sticky card of the reconstructed 1624 border of the Alatyr uyezd. */
export function StanyUyezdCard({ uyezd, onClose }: StanyUyezdCardProps) {
  return (
    <section className="stany-card stany-uyezd-card" aria-label="Граница уезда" aria-live="polite">
      <div className="stany-card__top">
        <p className="stany-card__kicker">Граница уезда · реконструкция</p>
        <button
          type="button"
          className="stany-card__close"
          aria-label="Закрыть карточку границы уезда"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <h3 className="stany-card__name">{uyezd.title}</h3>
      <p className="stany-uyezd__meta">Площадь ≈ {formatAreaKm2(uyezd.areaKm2)} км²</p>
      <p className="stany-uyezd__source">{uyezd.source}</p>
      <h4 className="stany-boundary__subhead">Опора</h4>
      <dl className="stany-boundary__anchors">
        {uyezd.anchors.map((anchor, index) => (
          <div className="stany-card__fact" key={`${anchor.name}-${index}`}>
            <dt>{anchor.name}</dt>
            <dd>{anchor.modern}</dd>
          </div>
        ))}
      </dl>
      <p className="stany-boundary__note">{uyezd.note}</p>
      <p className="stany-boundary__disclaimer">{uyezd.disclaimer}</p>
    </section>
  );
}

export default StanyUyezdCard;
