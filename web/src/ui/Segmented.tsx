import styles from './Segmented.module.css';

type Props<T extends string> = {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  // Stretches over the row, segments sharing the width (phone toolbars).
  fill?: boolean;
  className?: string;
};

/** Small single-choice group; the label is read by assistive tech only when it is not visible. */
export function Segmented<T extends string>({ label, value, options, onChange, fill = false, className }: Props<T>) {
  const cls = [styles.segmented, fill ? styles.fill : '', className].filter(Boolean).join(' ');
  return (
    <div role="group" aria-label={label} className={cls}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          className={styles.segment}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
