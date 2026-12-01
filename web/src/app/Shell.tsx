import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useRef, useState } from 'react';
import { matchPath, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { apiFetch } from '../api/client';
import { queryKeys, type Account } from '../api/queries';
import { session } from '../api/session';
import { CashDeskProvider } from '../features/cash/CashDesk';
import { SendMoneyProvider, useSendMoney } from '../features/transfer/SendMoney';
import { ArrowLeftRight } from 'lucide-react';
import { IconLogout } from '../ui/icons';
import { isLink, itemKey, menuFor, pageTitle, passwordItem, type Menu, type MenuItem } from './menu';
import { TabBar } from './TabBar';
import { useSession } from './useSession';
import styles from './Shell.module.css';

function NavItem({ item }: { item: MenuItem }) {
  const { openSendMoney } = useSendMoney();
  if (!isLink(item)) {
    // An action, not a page: no active state.
    return (
      <li>
        <button
          type="button"
          className={styles.item}
          title={item.label}
          aria-haspopup="dialog"
          onClick={(e) => openSendMoney({ opener: e.currentTarget })}
        >
          {item.icon}
          <span className={styles.label}>{item.label}</span>
        </button>
      </li>
    );
  }
  return (
    <li>
      <NavLink
        to={item.to}
        end={item.to === '/'}
        title={item.label}
        className={({ isActive }) => (isActive ? `${styles.item} ${styles.active}` : styles.item)}
      >
        {({ isActive }) => (
          <>
            {item.icon}
            <span className={styles.label}>{item.label}</span>
            {isActive ? <span className={styles.dot} aria-hidden="true" /> : null}
          </>
        )}
      </NavLink>
    </li>
  );
}

function NavList({ menu }: { menu: Menu }) {
  return (
    <>
      {menu.groups.map((group) => (
        <div key={group.label}>
          <p className={styles.group} id={`side-${group.label}`}>
            {group.label}
          </p>
          <ul className={styles.list} aria-labelledby={`side-${group.label}`}>
            {group.items.map((item) => (
              <NavItem key={itemKey(item)} item={item} />
            ))}
          </ul>
        </div>
      ))}
      <ul className={`${styles.list} ${styles.footer}`}>
        <NavItem item={passwordItem} />
      </ul>
    </>
  );
}

export function Shell() {
  const { user, mustChangePassword } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [leaving, setLeaving] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const lastPath = useRef(location.pathname);
  // The account page's name for the breadcrumb, read from the page's own query (never fetched here).
  const accountId = matchPath('/hesaplar/:id', location.pathname)?.params.id;
  const crumbAccount = useQuery<Account>({ queryKey: queryKeys.account(accountId ?? ''), queryFn: skipToken });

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
  // On a phone only the last part shows.
  const crumbs = [menu.section, title, accountId ? crumbAccount.data?.name : null].filter((c): c is string => Boolean(c));
  // A pending password change hides the menu: no other page is reachable yet.
  const restricted = mustChangePassword;
  const userName = user.fullName ?? user.email;

  return (
    <SendMoneyProvider>
      <CashDeskProvider enabled={user.role === 'Customer' && !restricted}>
        <div className={restricted ? `${styles.shell} ${styles.restricted}` : styles.shell}>
          {restricted ? null : (
            <nav className={`${styles.side} ${styles.glass} no-print`} aria-label="Ana gezinme">
              <div className={styles.brand}>
                <span className={styles.logo} aria-hidden="true">
                  <ArrowLeftRight size={18} strokeWidth={2.2} />
                </span>
                <span className={styles.brandText}>
                  FinancialTransfer
                  <span className={styles.section}>{menu.section}</span>
                </span>
              </div>
              <NavList menu={menu} />
            </nav>
          )}

          <div className={styles.column}>
            <header className={`${styles.topbar} ${styles.glass} no-print`}>
              <div className={styles.crumb}>
                {crumbs.map((c, i) => (
                  <Fragment key={i}>
                    {i > 0 ? (
                      <span className={styles.crumbSep} aria-hidden="true">
                        /
                      </span>
                    ) : null}
                    <span className={i > 0 && i === crumbs.length - 1 ? styles.crumbCurrent : styles.crumbSection}>{c}</span>
                  </Fragment>
                ))}
              </div>
              <div className={styles.user}>
                <span className={styles.name}>{userName}</span>
                <span className={styles.avatar} aria-hidden="true">
                  {initials(userName)}
                </span>
                {/* On a phone Çıkış lives in the "Menü" sheet, unless there is no tab bar. */}
                <span className={restricted ? undefined : styles.desktopOnly}>
                  <button
                    type="button"
                    className={styles.logout}
                    aria-label="Çıkış"
                    title="Çıkış"
                    disabled={leaving}
                    aria-busy={leaving || undefined}
                    onClick={() => void logout()}
                  >
                    <IconLogout />
                  </button>
                </span>
              </div>
            </header>

            <main ref={mainRef} tabIndex={-1} className={restricted ? styles.main : `${styles.main} ${styles.withTabs}`}>
              <div className={styles.content}>
                <Outlet />
              </div>
            </main>
          </div>

          {restricted ? null : <TabBar menu={menu} userName={userName} leaving={leaving} onLogout={() => void logout()} />}
        </div>
      </CashDeskProvider>
    </SendMoneyProvider>
  );
}

// "Ayşe Yılmaz" → "AY"; an e-mail gives its first two letters.
export function initials(name: string): string {
  const words = name.split(/[\s@.]+/).filter(Boolean);
  const letters = words.length > 1 && !name.includes('@') ? words[0][0] + words[1][0] : (words[0] ?? '').slice(0, 2);
  return letters.toLocaleUpperCase('tr-TR');
}
