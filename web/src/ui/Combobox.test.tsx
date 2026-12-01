import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Combobox } from './Combobox';
import type { SelectOption } from './Select';

const PEOPLE: SelectOption[] = [
  { value: 'c1', label: 'Ayşe Yılmaz', meta: 'ayse@ft.local' },
  { value: 'c2', label: 'Ali Demir', meta: 'ali@ft.local' },
  { value: 'c3', label: 'Mehmet Kaya', meta: 'mehmet@ft.local' },
];

type HarnessProps = { onSearch?: (t: string) => void; loading?: boolean; loadError?: string | null; initial?: SelectOption | null };

function Harness({ onSearch, loading, loadError, initial = null }: HarnessProps) {
  const [term, setTerm] = useState('');
  const [selected, setSelected] = useState<SelectOption | null>(initial);
  const options = PEOPLE.filter((p) => p.label.toLocaleLowerCase('tr').includes(term.toLocaleLowerCase('tr')));
  return (
    <>
      <Combobox
        label="Müşteri"
        placeholder="Tüm sistem"
        selected={selected}
        options={loading || loadError ? [] : options}
        loading={loading}
        loadError={loadError}
        onSearch={(t) => {
          setTerm(t);
          onSearch?.(t);
        }}
        onSelect={setSelected}
        onClear={() => setSelected(null)}
        clearLabel="Müşteriyi temizle"
      />
      <button type="button">dışarı</button>
    </>
  );
}

function activeOption(box: HTMLElement) {
  return document.getElementById(box.getAttribute('aria-activedescendant') ?? '');
}

describe('Combobox', () => {
  it('Combobox_Input_HasComboboxAria', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const box = screen.getByRole('combobox', { name: 'Müşteri' });
    expect(box.tagName).toBe('INPUT');
    expect(box).toHaveAttribute('aria-expanded', 'false');
    expect(box).toHaveAttribute('aria-autocomplete', 'list');
    expect(box).toHaveAttribute('placeholder', 'Tüm sistem');
    expect(box).not.toHaveAttribute('aria-controls');

    await user.click(box);
    expect(box).toHaveAttribute('aria-expanded', 'true');
    const list = screen.getByRole('listbox', { name: 'Müşteri' });
    expect(box).toHaveAttribute('aria-controls', list.id);
    expect(screen.getAllByRole('option')).toHaveLength(3);
    expect(screen.getByRole('option', { name: /Ali Demir/ })).toHaveTextContent('ali@ft.local');
    expect(box).toHaveFocus();
  });

  it('Combobox_Typing_DebouncesThenListsResults', async () => {
    const onSearch = vi.fn();
    const user = userEvent.setup();
    render(<Harness onSearch={onSearch} />);

    await user.type(screen.getByRole('combobox', { name: 'Müşteri' }), 'meh');
    expect(onSearch).not.toHaveBeenCalled();
    await waitFor(() => expect(onSearch).toHaveBeenCalledWith('meh'));
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('option')).toHaveTextContent('Mehmet Kaya');
  });

  it('Combobox_Keyboard_ArrowsAndEnterSelect', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const box = screen.getByRole('combobox', { name: 'Müşteri' });
    box.focus();

    await user.keyboard('{ArrowDown}');
    expect(box).toHaveAttribute('aria-expanded', 'true');
    expect(box).not.toHaveAttribute('aria-activedescendant');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(activeOption(box)).toHaveTextContent('Ali Demir');
    await user.keyboard('{ArrowUp}');
    expect(activeOption(box)).toHaveTextContent('Ayşe Yılmaz');
    await user.keyboard('{ArrowDown}{Enter}');

    expect(box).toHaveAttribute('aria-expanded', 'false');
    expect(box).toHaveValue('Ali Demir');
    expect(box).toHaveFocus();
  });

  it('Combobox_Escape_ClosesAndRestoresSelection', async () => {
    const user = userEvent.setup();
    render(<Harness initial={PEOPLE[2]} />);
    const box = screen.getByRole('combobox', { name: 'Müşteri' });
    expect(box).toHaveValue('Mehmet Kaya');

    await user.clear(box);
    await user.type(box, 'ay');
    expect(box).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');

    expect(box).toHaveAttribute('aria-expanded', 'false');
    expect(box).toHaveValue('Mehmet Kaya');
  });

  it('Combobox_MouseAndOutsideClick', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const box = screen.getByRole('combobox', { name: 'Müşteri' });

    await user.click(box);
    await user.click(screen.getByRole('option', { name: /Mehmet Kaya/ }));
    expect(box).toHaveValue('Mehmet Kaya');
    expect(box).toHaveFocus();

    await user.click(box);
    expect(screen.getByRole('option', { name: /Mehmet Kaya/ })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('button', { name: 'dışarı' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('Combobox_Clear_ResetsToEmpty', async () => {
    const user = userEvent.setup();
    render(<Harness initial={PEOPLE[0]} />);
    const box = screen.getByRole('combobox', { name: 'Müşteri' });

    await user.click(screen.getByRole('button', { name: 'Müşteriyi temizle' }));
    expect(box).toHaveValue('');
    expect(box).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Müşteriyi temizle' })).not.toBeInTheDocument();
  });

  it('Combobox_StatusRows_LoadingEmptyAndError', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Harness loading />);
    await user.click(screen.getByRole('combobox', { name: 'Müşteri' }));
    expect(screen.getByRole('status')).toHaveTextContent('Aranıyor…');

    rerender(<Harness loadError="Müşteriler yüklenemedi" />);
    expect(screen.getByRole('status')).toHaveTextContent('Müşteriler yüklenemedi');

    rerender(<Harness />);
    await user.type(screen.getByRole('combobox', { name: 'Müşteri' }), 'zz');
    expect(await screen.findByText('Sonuç yok')).toBeInTheDocument();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });
});
