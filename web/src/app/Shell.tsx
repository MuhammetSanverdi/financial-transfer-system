import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { apiFetch } from '../api/client';
import { session } from '../api/session';
import { Button } from '../ui/Button';
import { IconMenu } from '../ui/icons';
import { menuFor, pageTitle, passwordItem, type Menu, type MenuItem } from './menu';
import { useSession } from './useSession';
import styles from './Shell.module.css';

const MENU_PANEL_ID = 'shell-menu';

function NavItem({ item, onNavigate }: { item: MenuItem; onNavigate: () => void }) {
  return (
    <li>
      <NavLink
        to={item.to}
        end={item.to === '/'}
        onClick={onNavigate}
        className={({ isActive }) => (isActive ? `${styles.item} ${styles.active}` : styles.item)}
      >
        {({ isActive }) => (
          <>
            {item.icon}
            {item.label}
            {isActive ? <span className={styles.dot} aria-hidden="true" /> : null}
          </>
        )}
      </NavLink>
    </li>
  );
}

function NavList({ menu, idPrefix, onNavigate }: { menu: Menu; idPrefix: string; onNavigate: () => void }) {
  return (
    <>
      {menu.groups.map((group) => (
        <div key={group.label}>
          <p className={styles.group} id={`${idPrefix}-${group.label}`}>
            {group.label}
          </p>
          <ul className={styles.list} aria-labelledby={`${idPrefix}-${group.label}`}>
            {group.items.map((item) => (
              <NavItem key={item.to} item={item} onNavigate={onNavigate} />
            ))}
          </ul>
        </div>
      ))}
      <ul className={`${styles.list} ${styles.footer}`}>
        <NavItem item={passwordItem} onNavigate={onNavigate} />
      </ul>
    </>
  );
}

export function Shell() {
  const { user, mustChangePassword } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Tied to the location key, so any navigation closes the menu panel.
  const [menuOpenAt, setMenuOpenAt] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const lastPath = useRef(location.pathname);
  const menuOpen = menuOpenAt === location.key;

  // After client-side navigation move focus to the new page (its h1, else main); not on first render.
  useEffect(() => {
    if (lastPath.current === location.pathname) return;
    lastPath.current = location.pathname;
    const main = mainRef.current;
    const heading = main?.querySelector<HTMLElement>('h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    } else {
      main?.focus();
    }
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMenuOpenAt(null);
      toggleRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  async function logout() {
    setLeaving(true);
    try {
      await apiFetch<void>('/api/auth/logout', { method: 'POST' });
    } catch {
      // The local sign-out must happen even if the server is unreachable.
    }
    // Leave synchronously first: clearing while still here would make the guard add ?next=.
    await navigate('/giris', { replace: true, flushSync: true });
    // After the pages unmounted, so no active query refetches in between.
    queryClient.clear();
    session.clear();
  }

  if (!user) return null;

  const menu = menuFor(user.role);
  const title = pageTitle(menu, location.pathname);
  // A pending password change hides the menu: no other page is reachable yet.
  const restricted = mustChangePassword;
  const closeMenu = () => setMenuOpenAt(null);

  return (
    <div className={styles.shell}>
      {restricted ? null : (
        <nav className={`${styles.side} ${styles.glass}`} aria-label="Ana gezinme">
          <div className={styles.brand}>FinancialTransfer</div>
          <span className={styles.section}>{menu.section}</span>
          <NavList menu={menu} idPrefix="side" onNavigate={closeMenu} />
        </nav>
      )}

      <div className={styles.column}>
        <header className={`${styles.topbar} ${styles.glass}`}>
          <div className={styles.lead}>
            {restricted ? null : (
              <Button
                ref={toggleRef}
                className={styles.menuButton}
                aria-expanded={menuOpen}
                aria-controls={MENU_PANEL_ID}
                onClick={() => setMenuOpenAt(menuOpen ? null : location.key)}
              >
                <IconMenu />
                Menü
              </Button>
            )}
            <div className={styles.crumb}>
              <span className={styles.crumbSection}>{menu.section}</span>
              {title ? (
                <>
                  <span className={styles.crumbSep} aria-hidden="true">
                    /
                  </span>
                  <span className={styles.crumbCurrent}>{title}</span>
                </>
              ) : null}
            </div>
          </div>
          <div className={styles.user}>
            <span className={styles.name}>{user.fullName ?? user.email}</span>
            <Button busy={leaving} onClick={() => void logout()}>
              Çıkış
            </Button>
          </div>
        </header>

        {restricted ? null : (
          <nav id={MENU_PANEL_ID} className={`${styles.panel} ${styles.glass}`} aria-label="Menü" hidden={!menuOpen}>
            <NavList menu={menu} idPrefix="panel" onNavigate={closeMenu} />
          </nav>
        )}

        <main ref={mainRef} tabIndex={-1} className={styles.main}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
