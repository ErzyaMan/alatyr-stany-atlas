import type { StanySettlement, StanyVillage } from '../types';
import {
  STANY_STATUS_LABELS,
  filterSettlementRecords,
  uniqueVillageNames,
  villagePagesLabel,
  type SettlementRecord,
} from '../lib/stanyMap';

export type StanySettlementCardProps =
  | {
      mode: 'settlement';
      /** Settlement shown in the card (merge note, parts and all records). */
      settlement: StanySettlement;
      /** Every record of the settlement across all revisions, in chronological order. */
      records: ReadonlyArray<SettlementRecord>;
      /** Selected part id; null means «Всё село» or a plain (non-merged) settlement. */
      activePart: string | null;
      /** Year of the currently selected revision. */
      activeYear: number;
      /** Key of the selected record in the current revision (`stan:index`). */
      activeKey: string | null;
      onClose: () => void;
      onSelectPart: (partId: string | null) => void;
      onOpenRecord: (record: SettlementRecord) => void;
    }
  | {
      mode: 'lost';
      entry: StanyVillage;
      period: string;
      onClose: () => void;
    };

const NO_RECORDS_NOTE = 'В разобранных источниках записей нет.';

function SettlementRecordRow({
  record,
  selected,
  onOpenRecord,
}: {
  record: SettlementRecord;
  selected: boolean;
  onOpenRecord: (record: SettlementRecord) => void;
}) {
  const { village } = record;
  const meta: string[] = [];
  const pagesLabel = villagePagesLabel(village);
  if (pagesLabel !== null) {
    meta.push(pagesLabel);
  }
  if (village.files !== null) {
    meta.push(`файлы ${village.files}`);
  }
  return (
    <button
      type="button"
      className={`stany-card__record${selected ? ' is-active' : ''}`}
      aria-pressed={selected}
      onClick={() => onOpenRecord(record)}
    >
      <span className="stany-card__record-head">
        <span className="stany-card__record-period">{record.period}</span>
        {selected && <span className="stany-card__record-badge">выбрано</span>}
        {village.afterCensus && (
          <span className="stany-card__record-after">после переписи</span>
        )}
      </span>
      <span className="stany-card__record-name">{village.name}</span>
      <span className="stany-card__record-meta">{village.delo}</span>
      {meta.length > 0 && <span className="stany-card__record-meta">{meta.join(' · ')}</span>}
      {village.status !== 'exact' && (
        <span className={`stany-card__hint stany-card__hint--${village.status}`}>
          {STANY_STATUS_LABELS[village.status]}
        </span>
      )}
    </button>
  );
}

function SettlementCard({
  settlement,
  records,
  activePart,
  activeYear,
  activeKey,
  onClose,
  onSelectPart,
  onOpenRecord,
}: Extract<StanySettlementCardProps, { mode: 'settlement' }>) {
  const visible = filterSettlementRecords(records, activePart);
  const names = uniqueVillageNames(visible);
  const showNames = names.length > 0 && !(names.length === 1 && names[0] === settlement.name);
  const activePartInfo = settlement.parts.find((part) => part.id === activePart);
  const grouped = settlement.parts.length > 0 && activePart === null;

  const renderRecord = (record: SettlementRecord) => {
    const selected = activeKey !== null && record.key === activeKey && record.year === activeYear;
    return (
      <SettlementRecordRow
        key={`${record.revisionId}:${record.key}`}
        record={record}
        selected={selected}
        onOpenRecord={onOpenRecord}
      />
    );
  };

  return (
    <section className="stany-card" aria-label="Поселение" aria-live="polite">
      <div className="stany-card__top">
        <p className="stany-card__kicker">Поселение</p>
        <button
          type="button"
          className="stany-card__close"
          aria-label="Закрыть карточку поселения"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <h3 className="stany-card__name">{settlement.name}</h3>

      {settlement.merge !== null && (
        <div className="stany-card__merge" role="note">
          <p className="stany-card__merge-title">Объединение · {settlement.merge.date}</p>
          <p className="stany-card__merge-text">{settlement.merge.text}</p>
          <p className="stany-card__merge-source">Источник: {settlement.merge.source}</p>
        </div>
      )}

      {settlement.parts.length > 0 && (
        <div className="stany-card__parts" role="group" aria-label="Части села">
          <button
            type="button"
            className={`stany-card__part${activePart === null ? ' is-active' : ''}`}
            aria-pressed={activePart === null}
            onClick={() => onSelectPart(null)}
          >
            Всё село
          </button>
          {settlement.parts.map((part) => {
            const hasRecords = records.some((record) => record.village.part === part.id);
            return (
              <button
                key={part.id}
                type="button"
                className={`stany-card__part${activePart === part.id ? ' is-active' : ''}`}
                aria-pressed={activePart === part.id}
                onClick={() => onSelectPart(part.id)}
              >
                {part.name}
                {hasRecords ? null : ' — нет записей'}
              </button>
            );
          })}
        </div>
      )}

      {showNames && (
        <p className="stany-card__names">
          <span>Прежние названия:</span> {names.join(', ')}
        </p>
      )}

      {visible.length === 0 ? (
        <p className="stany-card__note">{activePartInfo?.note ?? NO_RECORDS_NOTE}</p>
      ) : grouped ? (
        <div className="stany-card__records">
          {settlement.parts.map((part) => {
            const partRecords = visible.filter((record) => record.village.part === part.id);
            return (
              <div key={part.id} className="stany-card__group-block">
                <p className="stany-card__group">{part.name}</p>
                {partRecords.length === 0 ? (
                  <p className="stany-card__note">{part.note ?? NO_RECORDS_NOTE}</p>
                ) : (
                  <ol className="stany-card__sublist">
                    {partRecords.map((record) => (
                      <li key={`${record.revisionId}:${record.key}`}>{renderRecord(record)}</li>
                    ))}
                  </ol>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <ol className="stany-card__records">
          {visible.map((record) => (
            <li key={`${record.revisionId}:${record.key}`}>{renderRecord(record)}</li>
          ))}
        </ol>
      )}
    </section>
  );
}

function LostCard({ entry, period, onClose }: { entry: StanyVillage; period: string; onClose: () => void }) {
  return (
    <section className="stany-card" aria-label="Выбранное поселение" aria-live="polite">
      <div className="stany-card__top">
        <p className="stany-card__kicker">Прежнее название</p>
        <button
          type="button"
          className="stany-card__close"
          aria-label="Закрыть карточку поселения"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <h3 className="stany-card__name">{entry.name}</h3>
      {entry.modern !== null && entry.modern !== '' && entry.modern !== entry.name && (
        <p className="stany-card__modern">Сейчас: {entry.modern}</p>
      )}
      <dl className="stany-card__facts">
        <div className="stany-card__fact">
          <dt>Период</dt>
          <dd>{period}</dd>
        </div>
        <div className="stany-card__fact">
          <dt>Шифр документа</dt>
          <dd>{entry.delo}</dd>
        </div>
        {entry.pages.trim() !== '' && (
          <div className="stany-card__fact">
            <dt>{entry.pagesKind === 'page' ? 'Страницы' : 'Листы'}</dt>
            <dd>{entry.pages}</dd>
          </div>
        )}
        {entry.files !== null && (
          <div className="stany-card__fact">
            <dt>Файлы</dt>
            <dd>{entry.files}</dd>
          </div>
        )}
      </dl>
      {entry.status !== 'exact' && STANY_STATUS_LABELS[entry.status] && (
        <p className={`stany-card__hint stany-card__hint--${entry.status}`}>
          {STANY_STATUS_LABELS[entry.status]}
        </p>
      )}
      {entry.afterCensus && <p className="stany-card__after">после переписи</p>}
    </section>
  );
}

/** Sticky card of the panel: consolidated settlement card or the legacy single lost-entry card. */
export function StanySettlementCard(props: StanySettlementCardProps) {
  if (props.mode === 'lost') {
    return <LostCard entry={props.entry} period={props.period} onClose={props.onClose} />;
  }
  return <SettlementCard {...props} />;
}

export default StanySettlementCard;
