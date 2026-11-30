import type { ReactNode } from 'react';
import { IconArrow, IconCard, IconChart, IconClock, IconHome, IconLock, IconRows, IconUsers } from '../ui/icons';

export type MenuItem = { to: string; label: string; icon: ReactNode };
export type MenuGroup = { label: string; items: MenuItem[] };
export type Menu = { section: string; groups: MenuGroup[] };

const customerMenu: Menu = {
  section: 'Bireysel',
  groups: [
    {
      label: 'Genel',
      items: [
        { to: '/', label: 'Özet', icon: <IconHome /> },
        { to: '/hesaplar', label: 'Hesaplarım', icon: <IconCard /> },
      ],
    },
    {
      label: 'Para',
      items: [
        { to: '/transfer', label: 'Transfer', icon: <IconArrow /> },
        { to: '/toplu-transfer', label: 'Toplu transfer', icon: <IconRows /> },
      ],
    },
    { label: 'Kayıtlar', items: [{ to: '/raporlar', label: 'Raporlar', icon: <IconChart /> }] },
  ],
};

const adminMenu: Menu = {
  section: 'Yönetim',
  groups: [
    { label: 'Müşteriler', items: [{ to: '/yonetim/musteriler', label: 'Müşteriler', icon: <IconUsers /> }] },
    { label: 'Para', items: [{ to: '/yonetim/islemler', label: 'İşlemler', icon: <IconClock /> }] },
    { label: 'Raporlar', items: [{ to: '/raporlar', label: 'Raporlar', icon: <IconChart /> }] },
  ],
};

export const passwordItem: MenuItem = { to: '/sifre-degistir', label: 'Şifre değiştir', icon: <IconLock /> };

export function menuFor(role: string): Menu {
  return role === 'Admin' ? adminMenu : customerMenu;
}

// Breadcrumb title: the menu item owning the path, else a known detail page.
export function pageTitle(menu: Menu, pathname: string): string | null {
  const items = [...menu.groups.flatMap((g) => g.items), passwordItem];
  const owner = items
    .filter((i) => (i.to === '/' ? pathname === '/' : pathname === i.to || pathname.startsWith(`${i.to}/`)))
    .sort((a, b) => b.to.length - a.to.length)[0];
  if (owner) return owner.label;
  if (pathname.startsWith('/islemler/')) return 'İşlem detayı';
  return null;
}
