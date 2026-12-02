import { ArrowLeftRight } from 'lucide-react';
import styles from './BrandLogo.module.css';

/** The app mark: the sidebar and the sign-in card show the same one. */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <span className={className ? `${styles.logo} ${className}` : styles.logo} aria-hidden="true">
      <ArrowLeftRight size={18} strokeWidth={2.2} />
    </span>
  );
}
