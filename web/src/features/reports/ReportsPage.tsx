import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useMyAccounts, type ReportPeriod } from '../../api/queries';
import { sortAccounts } from '../../lib/accounts';
import { oneOf } from '../../lib/oneOf';
import { useSession } from '../../app/useSession';
import { DatePicker } from '../../ui/DatePicker';
import { EmptyState } from '../../ui/EmptyState';
import { Panel } from '../../ui/Panel';
import { LoadError } from '../accounts/states';
import page from '../../app/Page.module.css';
import { PeriodicTab, PERIODS as PERIOD_OPTIONS } from './PeriodicTab';
import { PeriodicSkeleton, StatementSkeleton, StatsSkeleton } from './ReportSkeletons';
import { DEFAULT_PRESET, defaultPeriod, PRESETS, presetRange, validateRange, type Preset } from './range';
import { emptyScope, ScopePicker, type Scope } from './ScopePicker';
import { Segmented } from '../../ui/Segmented';
import { StatementTab } from './StatementTab';
import { StatsTab } from './StatsTab';
import styles from './Reports.module.css';

const TABS = [
  { id: 'ekstre', label: 'Ekstre' },
  { id: 'donemsel', label: 'Dönemsel' },
  { id: 'istatistik', label: 'İstatistik' },
] as const;

const PRESET_OPTIONS: { value: Preset; label: string }[] = [
  { value: '30', label: 'Son 30 gün' },
  { value: 'ay', label: 'Bu ay' },
  { value: 'gecen', label: 'Geçen ay' },
  { value: '90', label: 'Son 90 gün' },
  { value: 'ozel', label: 'Özel' },
];

const PERIODS: readonly ReportPeriod[] = ['Daily', 'Weekly', 'Monthly'];

// The chosen tab's own loading shape while the customer's accounts load.
function TabSkeleton({ tab, period, onPeriod }: { tab: (typeof TABS)[number]['id']; period: ReportPeriod; onPeriod: (p: ReportPeriod) => void }) {
  if (tab === 'ekstre') return <StatementSkeleton />;
  if (tab === 'istatistik') return <StatsSkeleton />;
  return (
    <>
      <Segmented label="Dönem" value={period} options={PERIOD_OPTIONS} onChange={onPeriod} />
      <PeriodicSkeleton />
    </>
  );
}

export function ReportsPage() {
  const { user } = useSession();
  const isAdmin = user?.role === 'Admin';
  const [params, setParams] = useSearchParams();
  // Fixed for the page's lifetime so preset ranges (and query keys) stay stable.
  const [now] = useState(() => new Date());
  // An account page's "Ekstre" link preselects its account.
  const [scope, setScope] = useState<Scope>(() => ({ ...emptyScope, accountId: params.get('hesap') ?? '' }));
  const accounts = useMyAccounts(!isAdmin);

  const tab = oneOf(params.get('tab'), TABS.map((t) => t.id), 'ekstre');
  const preset = oneOf(params.get('r'), PRESETS, DEFAULT_PRESET);
  const range = preset === 'ozel' ? { from: params.get('from') ?? '', to: params.get('to') ?? '' } : presetRange(preset, now);
  const errors = preset === 'ozel' ? validateRange(range.from, range.to) : {};
  const rangeOk = Object.keys(errors).length === 0;
  // The URL wins; otherwise the period follows the range length.
  const period = oneOf(params.get('period'), PERIODS, rangeOk ? defaultPeriod(preset, range.from, range.to) : 'Daily');

  function update(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  }

  function choosePreset(p: Preset) {
    // Custom starts from what is on screen, so the user edits instead of retyping.
    if (p === 'ozel') update({ r: p, from: range.from || null, to: range.to || null });
    else update({ r: p === DEFAULT_PRESET ? null : p, from: null, to: null });
  }

  const reportScope = isAdmin ? { accountId: scope.accountId, customerId: scope.customer?.id } : { accountId: scope.accountId };
  const statementAccount = scope.accountId || (isAdmin ? '' : (sortAccounts(accounts.data ?? [])[0]?.id ?? ''));

  let body;
  if (!isAdmin && accounts.isPending) body = <TabSkeleton tab={tab} period={period} onPeriod={(p) => update({ period: p })} />;
  else if (!isAdmin && accounts.isError) body = <Panel><LoadError error={accounts.error} onRetry={() => accounts.refetch()} /></Panel>;
  else if (!isAdmin && (accounts.data ?? []).length === 0)
    body = <Panel><EmptyState title="Henüz hesabınız yok." description="Rapor almak için önce bir hesap açın." /></Panel>;
  else if (!rangeOk) body = null;
  else if (tab === 'ekstre') body = <StatementTab accountId={statementAccount} range={range} />;
  else if (tab === 'donemsel')
    body = <PeriodicTab range={range} scope={reportScope} period={period} onPeriod={(p) => update({ period: p })} />;
  else body = <StatsTab range={range} scope={reportScope} systemWide={isAdmin && !scope.customer} />;

  return (
    <div className={page.page}>
      <div className={page.head}>
        <h1 className={page.title}>Raporlar</h1>
        <p className={page.sub}>{isAdmin ? 'Tüm sistem veya seçtiğiniz müşteri için.' : 'Hesaplarınızın ekstresi ve özetleri.'}</p>
      </div>

      <div role="tablist" aria-label="Rapor türü" className={styles.tabs}>
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={t.id === tab}
            aria-controls="reports-panel"
            tabIndex={t.id === tab ? 0 : -1}
            className={styles.tab}
            onClick={() => update({ tab: t.id === 'ekstre' ? null : t.id })}
            onKeyDown={(e) => {
              const i = TABS.findIndex((x) => x.id === tab);
              let target = -1;
              if (e.key === 'ArrowRight') target = (i + 1) % TABS.length;
              else if (e.key === 'ArrowLeft') target = (i + TABS.length - 1) % TABS.length;
              else if (e.key === 'Home') target = 0;
              else if (e.key === 'End') target = TABS.length - 1;
              if (target < 0) return;
              e.preventDefault();
              const next = TABS[target];
              update({ tab: next.id === 'ekstre' ? null : next.id });
              document.getElementById(`tab-${next.id}`)?.focus();
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="reports-panel" aria-labelledby={`tab-${tab}`} className={styles.panel}>
        <div className={styles.filters}>
          <Segmented label="Tarih aralığı" value={preset} options={PRESET_OPTIONS} onChange={choosePreset} />
          {preset === 'ozel' ? (
            <div className={styles.dates}>
              <DatePicker
                label="Başlangıç"
                value={range.from}
                max={range.to || undefined}
                onChange={(v) => update({ from: v })}
                error={errors.from}
              />
              <DatePicker
                label="Bitiş"
                value={range.to}
                min={range.from || undefined}
                onChange={(v) => update({ to: v })}
                error={errors.to}
              />
            </div>
          ) : null}
          <ScopePicker scope={scope} onChange={setScope} requireAccount={tab === 'ekstre'} />
        </div>
        {body}
      </div>
    </div>
  );
}
