import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Select } from './Select';

const OPTIONS = [
  { value: 'TRY', label: 'Türk lirası' },
  { value: 'USD', label: 'ABD doları' },
  { value: 'EUR', label: 'Euro' },
  { value: 'GBP', label: 'İngiliz sterlini' },
  { value: 'CHF', label: 'İsviçre frangı' },
];

function Harness({ onChange, error }: { onChange?: (v: string) => void; error?: string }) {
  const [value, setValue] = useState('USD');
  return (
    <>
      <Select
        label="Para birimi"
        value={value}
        error={error}
        onChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
        options={OPTIONS}
      />
      <button type="button">dışarı</button>
    </>
  );
}

function activeOption(box: HTMLElement) {
  return document.getElementById(box.getAttribute('aria-activedescendant') ?? '');
}

describe('Select', () => {
  it('Select_Combobox_IsLabelledAndShowsValue', () => {
    render(<Harness error="Geçersiz" />);
    const box = screen.getByRole('combobox', { name: 'Para birimi' });
    expect(box).toHaveTextContent('ABD doları');
    expect(box).toHaveAttribute('aria-haspopup', 'listbox');
    expect(box).toHaveAttribute('aria-expanded', 'false');
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveAccessibleDescription('Geçersiz');
  });

  it('Select_Click_OpensListbox_ClickPicks', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const box = screen.getByRole('combobox', { name: 'Para birimi' });
    await user.click(box);
    const list = screen.getByRole('listbox', { name: 'Para birimi' });
    expect(box).toHaveAttribute('aria-controls', list.id);
    expect(within(list).getByRole('option', { selected: true })).toHaveTextContent('ABD doları');
    expect(box).toHaveFocus();
    await user.click(within(list).getByRole('option', { name: 'Euro' }));
    expect(onChange).toHaveBeenCalledWith('EUR');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(box).toHaveTextContent('Euro');
    expect(box).toHaveFocus();
  });

  it('Select_KeyboardArrowAndEnter_Selects', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const box = screen.getByRole('combobox', { name: 'Para birimi' });
    box.focus();
    await user.keyboard('{ArrowDown}');
    expect(activeOption(box)).toHaveTextContent('ABD doları');
    await user.keyboard('{ArrowDown}');
    expect(activeOption(box)).toHaveTextContent('Euro');
    await user.keyboard('{End}');
    expect(activeOption(box)).toHaveTextContent('İsviçre frangı');
    await user.keyboard('{Home}');
    expect(activeOption(box)).toHaveTextContent('Türk lirası');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledWith('EUR');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('Select_Typeahead_FoldsTurkishLetters', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const box = screen.getByRole('combobox', { name: 'Para birimi' });
    box.focus();
    await user.keyboard(' ');
    await user.keyboard('t');
    expect(activeOption(box)).toHaveTextContent('Türk lirası');
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('TRY');
  });

  it('Select_OutsideClick_Closes', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('combobox', { name: 'Para birimi' }));
    await user.click(screen.getByRole('button', { name: 'dışarı' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('Select_NoOptions_HasNoActiveDescendant', async () => {
    const user = userEvent.setup();
    render(<Select label="Hesap" value="" onChange={vi.fn()} options={[]} placeholder="Hesap yok" />);
    const box = screen.getByRole('combobox', { name: 'Hesap' });
    box.focus();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(box).toHaveAttribute('aria-expanded', 'true');
    expect(box).not.toHaveAttribute('aria-activedescendant');
  });
});
