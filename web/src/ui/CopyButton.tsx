import { IconCopy } from './icons';
import { useToast } from './Toast';
import styles from './CopyButton.module.css';

type Props = {
  text: string;
  // Accessible name, e.g. "Vadesiz TL hesap numarasını kopyala".
  label: string;
  // Toast text, e.g. "Hesap numarası kopyalandı"; failure says "… kopyalanamadı".
  what: string;
  title?: string;
};

/** Icon button that copies `text` and confirms with a toast. */
export function CopyButton({ text, label, what, title }: Props) {
  const toast = useToast();

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} kopyalandı`);
    } catch {
      toast.error(`${what} kopyalanamadı`);
    }
  }

  return (
    <button type="button" className={styles.copy} aria-label={label} title={title ?? label} onClick={copy}>
      <IconCopy />
    </button>
  );
}
