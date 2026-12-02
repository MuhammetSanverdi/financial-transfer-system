import { ArrowLeftRight } from 'lucide-react';
import styles from './BrandLogo.module.css';

/** The app mark: the sidebar and the sign-in card show the same one; `large` on the sign-in card. */
export function BrandLogo({ className, large = false }: { className?: string; large?: boolean }) {
  const cls = [styles.logo, large ? styles.large : '', className].filter(Boolean).join(' ');
  return (
    <span className={cls} aria-hidden="true">
      <ArrowLeftRight size={large ? 22 : 18} strokeWidth={2.2} />
    </span>
  );
}
