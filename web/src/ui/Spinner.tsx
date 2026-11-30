import styles from './Spinner.module.css';

type Props = {
  size?: number;
  label?: string;
  // Inside a control that already announces its busy state.
  decorative?: boolean;
};

export function Spinner({ size = 24, label = 'Yükleniyor', decorative = false }: Props) {
  return (
    <span
      className={styles.spinner}
      style={{ width: size, height: size }}
      {...(decorative ? { 'aria-hidden': true } : { role: 'status', 'aria-label': label })}
    />
  );
}
