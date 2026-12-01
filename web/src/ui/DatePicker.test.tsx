import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatePicker } from './DatePicker';

function Harness({ initial, onChange, min, max }: { initial: string; onChange?: (v: string) => void; min?: string; max?: string }) {
  const [v, setV] = useState(initial);
  return (
    <>
      <DatePicker
        label="Başlangıç"
        value={v}
        min={min}
        max={max}
        hint="İstanbul günü"
        onChange={(n) => {
          setV(n);
          onChange?.(n);
        }}
      />
      <button type="button">dışarı</button>
    </>
  );
}

function setPhone(phone: boolean) {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: phone && q.includes('max-width'),
    media: q,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

const trigger = () => screen.getByRole('button', { name: /Başlangıç/ });

describe('DatePicker', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // 18 Kasım 2026, 10:07 in Istanbul
    vi.setSystemTime(new Date('2026-11-18T07:07:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
    // @ts-expect-error jsdom has no matchMedia
    delete window.matchMedia;
  });

  it('DatePicker_Trigger_ShowsTurkishDateAndIsLabelled', () => {
    render(<Harness initial="2026-11-30" />);
    expect(trigger()).toHaveTextContent('30.11.2026');
    expect(trigger()).toHaveAttribute('aria-haspopup', 'dialog');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(trigger()).toHaveAccessibleDescription('İstanbul günü');
    expect(screen.getByLabelText('Başlangıç')).toBe(trigger());
  });

  it('DatePicker_Empty_ShowsFormatPlaceholder', () => {
    render(<Harness initial="" />);
    expect(trigger()).toHaveTextContent('gg.aa.yyyy');
  });

  it('DatePicker_Calendar_MondayFirstTurkishNamesTodayAndSelected', async () => {
    const user = userEvent.setup();
    render(<Harness initial="2026-11-20" />);
    await user.click(trigger());
    const dialog = screen.getByRole('dialog', { name: 'Başlangıç' });
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    const grid = within(dialog).getByRole('grid', { name: 'Kasım 2026' });
    const heads = within(grid).getAllByRole('columnheader').map((h) => h.textContent);
    expect(heads).toEqual(['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']);
    // Kasım 2026 starts on a Sunday: the first row starts with Monday 26 Ekim.
    const cells = within(grid).getAllByRole('gridcell');
    expect(cells).toHaveLength(42);
    expect(cells[0]).toHaveAccessibleName('26 Ekim 2026 Pazartesi');
    const selected = within(grid).getByRole('gridcell', { selected: true });
    expect(selected).toHaveAccessibleName('20 Kasım 2026 Cuma');
    expect(selected).toHaveFocus();
    expect(within(grid).getByRole('gridcell', { name: '18 Kasım 2026 Çarşamba' })).toHaveAttribute('aria-current', 'date');
  });

  it('DatePicker_Keyboard_MovesByDayWeekMonthAndEnterSelects', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial="2026-11-20" onChange={onChange} />);
    await user.click(trigger());
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('gridcell', { name: '21 Kasım 2026 Cumartesi' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('gridcell', { name: '28 Kasım 2026 Cumartesi' })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('gridcell', { name: '23 Kasım 2026 Pazartesi' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('gridcell', { name: '29 Kasım 2026 Pazar' })).toHaveFocus();
    await user.keyboard('{PageDown}');
    expect(screen.getByRole('grid', { name: 'Aralık 2026' })).toBeInTheDocument();
    expect(screen.getByRole('gridcell', { name: '29 Aralık 2026 Salı' })).toHaveFocus();
    await user.keyboard('{PageUp}{ArrowUp}');
    expect(screen.getByRole('grid', { name: 'Kasım 2026' })).toBeInTheDocument();
    expect(screen.getByRole('gridcell', { name: '22 Kasım 2026 Pazar' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('2026-11-22');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger()).toHaveTextContent('22.11.2026');
    expect(trigger()).toHaveFocus();
  });

  it('DatePicker_MonthButtons_ChangeTheShownMonth', async () => {
    const user = userEvent.setup();
    render(<Harness initial="2026-01-31" />);
    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: 'Sonraki ay' }));
    expect(screen.getByRole('grid', { name: 'Şubat 2026' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Önceki ay' }));
    await user.click(screen.getByRole('button', { name: 'Önceki ay' }));
    expect(screen.getByRole('grid', { name: 'Aralık 2025' })).toBeInTheDocument();
  });

  it('DatePicker_ClickDay_EmitsIsoDate', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial="" onChange={onChange} />);
    await user.click(trigger());
    // An empty value opens on today's month.
    await user.click(screen.getByRole('gridcell', { name: '3 Kasım 2026 Salı' }));
    expect(onChange).toHaveBeenCalledWith('2026-11-03');
    expect(trigger()).toHaveTextContent('03.11.2026');
  });

  it('DatePicker_TodayAndClear', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial="2026-01-05" onChange={onChange} />);
    await user.click(trigger());
    expect(screen.getByRole('grid', { name: 'Ocak 2026' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bugün' }));
    expect(onChange).toHaveBeenLastCalledWith('2026-11-18');
    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: 'Temizle' }));
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(trigger()).toHaveTextContent('gg.aa.yyyy');
  });

  it('DatePicker_MinMax_DaysOutsideCannotBePicked', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial="2026-11-10" min="2026-11-05" max="2026-11-15" onChange={onChange} />);
    await user.click(trigger());
    const early = screen.getByRole('gridcell', { name: '4 Kasım 2026 Çarşamba' });
    expect(early).toHaveAttribute('aria-disabled', 'true');
    await user.click(early);
    expect(onChange).not.toHaveBeenCalled();
    // Today (18th) is past max.
    expect(screen.getByRole('button', { name: 'Bugün' })).toBeDisabled();
    await user.click(screen.getByRole('gridcell', { name: '15 Kasım 2026 Pazar' }));
    expect(onChange).toHaveBeenCalledWith('2026-11-15');
  });

  it('DatePicker_EscapeAndOutsideClick_CloseWithoutChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial="2026-11-20" onChange={onChange} />);
    await user.click(trigger());
    await user.keyboard('{ArrowRight}{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();
    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: 'dışarı' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveTextContent('20.11.2026');
  });

  it('DatePicker_ImpossibleValue_ShownAsIsAndOpensOnToday', async () => {
    const user = userEvent.setup();
    render(<Harness initial="2026-13-45" />);
    expect(trigger()).toHaveTextContent('2026-13-45');
    await user.click(trigger());
    expect(screen.getByRole('gridcell', { name: '18 Kasım 2026 Çarşamba' })).toHaveFocus();
  });

  it('DatePicker_Phone_OpensModalSheet', async () => {
    setPhone(true);
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial="2026-11-20" onChange={onChange} />);
    await user.click(trigger());
    const sheet = screen.getByRole('dialog', { name: 'Başlangıç' });
    expect(sheet).toHaveAttribute('aria-modal', 'true');
    await user.click(within(sheet).getByRole('gridcell', { name: '27 Kasım 2026 Cuma' }));
    expect(onChange).toHaveBeenCalledWith('2026-11-27');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();
  });
});
