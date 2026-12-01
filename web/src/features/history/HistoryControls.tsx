import { useRef, useState, type ReactNode } from 'react';
import type { Currency } from '../../lib/labels';
import { usePhone } from '../../ui/usePhone';
import { ActiveFilterChips } from './ActiveFilterChips';
import { activeFilterCount, FilterButton, HistoryFilters, TypeSegment } from './HistoryFilters';
import type { FilterErrors, HistoryFilter } from './historyFilter';
import styles from './HistoryControls.module.css';

type Props = {
  filter: HistoryFilter;
  errors: FilterErrors;
  currency?: Currency;
  onChange: (next: HistoryFilter) => void;
  onClear: () => void;
  // Left of the toolbar, e.g. the list's heading.
  lead?: ReactNode;
  // More controls in the toolbar, e.g. the admin's customer scope.
  extra?: ReactNode;
  // The page shows the filter panel elsewhere (the wide account page's side column).
  panelElsewhere?: boolean;
};

/**
 * Type segment, "Filtrele" and the active filter chips over a history list.
 * The other filters open in a bottom sheet on a phone and in place under the toolbar on larger screens.
 */
export function HistoryControls({ filter, errors, currency, onChange, onClear, lead, extra, panelElsewhere = false }: Props) {
  const phone = usePhone();
  const [panelOpen, setPanelOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // An invalid filter (e.g. a hand-edited URL) keeps the panel open so its error is seen.
  const hasErrors = Object.keys(errors).length > 0;
  const showPanel = !phone && !panelElsewhere && (panelOpen || hasErrors);
  const count = activeFilterCount(filter);

  return (
    <>
      <div className={styles.toolbar}>
        {lead ? <div className={styles.lead}>{lead}</div> : null}
        <div className={styles.segment}>
          <TypeSegment filter={filter} onChange={onChange} fill={phone} />
        </div>
        {extra}
        {panelElsewhere ? null : (
          <FilterButton
            ref={buttonRef}
            count={count}
            expanded={phone ? undefined : showPanel}
            onClick={() => (phone ? setSheetOpen(true) : setPanelOpen(!showPanel))}
          />
        )}
      </div>
      {showPanel ? <HistoryFilters filter={filter} errors={errors} currency={currency} onChange={onChange} mode="panel" /> : null}
      {phone && sheetOpen ? (
        <HistoryFilters
          filter={filter}
          errors={errors}
          currency={currency}
          onChange={onChange}
          mode="sheet"
          onClose={() => setSheetOpen(false)}
          returnFocus={buttonRef}
        />
      ) : null}
      <ActiveFilterChips filter={filter} currency={currency} onChange={onChange} onClear={onClear} />
    </>
  );
}
