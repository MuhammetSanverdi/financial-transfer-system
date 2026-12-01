import { Link } from 'react-router';
import { IconLeft } from '../ui/icons';
import page from './Page.module.css';

/** "‹ Hesaplarım" above a detail page. */
export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className={`${page.back} no-print`}>
      <IconLeft size={16} />
      {label}
    </Link>
  );
}
