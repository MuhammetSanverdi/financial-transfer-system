import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useSendMoney } from '../features/transfer/SendMoney';
import { Button } from '../ui/Button';
import { IconMenu } from '../ui/icons';
import { Sheet } from '../ui/Sheet';
import { activeItem, isLink, phoneNav, type Menu } from './menu';
import styles from './TabBar.module.css';

// Below this width the tab bar replaces the side menu (see Shell.module.css).
const PHONE_MEDIA = '(max-width: 599.98px)';

type Props = { menu: Menu; userName: string; leaving: boolean; onLogout: () => void };

/** Phone navigation: a floating tab bar; its "Menü" tab opens a sheet with the remaining pages and Çıkış. */
export function TabBar({ menu, userName, leaving, onLogout }: Props) {
  const location = useLocation();
  const barRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  // Tied to the location key, so any navigation closes the sheet.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === location.key;
  const close = () => setOpenAt(null);
  const { openSendMoney } = useSendMoney();

  // Widening to the desktop layout hides the bar, so its sheet closes too.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(PHONE_MEDIA);
    const onChange = () => {
      if (!mq.matches) setOpenAt(null);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const { tabs, more } = phoneNav(menu);
  const active = activeItem(menu, location.pathname);
  const inMore = active !== undefined && more.includes(active);

  return (
    <>
      <nav ref={barRef} className={`${styles.bar} no-print`} aria-label="Sekmeler" data-tabbar="" data-sheet={open || undefined}>
        {tabs.map((item) =>
          isLink(item) ? (
            <Link
              key={item.to}
              to={item.to}
              className={styles.tab}
              aria-current={item === active ? 'page' : undefined}
              data-on={(item === active && !open) || undefined}
            >
              {item.icon}
              <span className={styles.label}>{item.tab}</span>
            </Link>
          ) : (
            // An action, not a page: never current. Named by the full label; the tab shows the short one.
            <button
              key={item.action}
              type="button"
              className={`${styles.tab} ${styles.send}`}
              aria-label={item.label}
              aria-haspopup="dialog"
              onClick={(e) => {
                close();
                openSendMoney({ opener: e.currentTarget });
              }}
            >
              {item.icon}
              <span className={styles.label}>{item.tab}</span>
            </button>
          ),
        )}
        <button
          ref={menuRef}
          type="button"
          className={styles.tab}
          aria-haspopup="dialog"
          aria-expanded={open}
          data-on={open || inMore || undefined}
          onClick={() => setOpenAt(open ? null : location.key)}
        >
          <IconMenu />
          <span className={styles.label}>Menü</span>
        </button>
      </nav>

      {open ? (
        <Sheet title="Menü" subtitle={userName} onClose={close} returnFocus={menuRef} keepLive={[barRef]} className={styles.sheet}>
          <ul className={styles.list}>
            {more.filter(isLink).map((item) => (
              <li key={item.to}>
                <Link to={item.to} className={styles.row} aria-current={item === active ? 'page' : undefined}>
                  {item.icon}
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className={styles.foot}>
            <Button size="lg" className={styles.logout} busy={leaving} onClick={onLogout}>
              Çıkış
            </Button>
          </div>
        </Sheet>
      ) : null}
    </>
  );
}
