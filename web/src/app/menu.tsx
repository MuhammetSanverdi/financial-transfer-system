import type { ReactNode } from 'react';
import { IconBatch, IconCard, IconChart, IconClock, IconHome, IconLock, IconSend, IconUsers } from '../ui/icons';

// `tab`: the short label when the item is a phone tab; other items go to the phone "Menü" sheet.
export type MenuLink = { to: string; label: string; icon: ReactNode; tab?: string };
// A menu entry that opens something in place instead of a page, e.g. the "Para gönder" modal.
export type MenuAction = { action: 'sendMoney'; label: string; icon: ReactNode; tab?: string };
export type MenuItem = MenuLink | MenuAction;
export type MenuGroup = { label: string; items: MenuItem[] };
// `detailTab`: the tab that owns a transaction detail page (/islemler/:number).
export type Menu = { section: string; groups: MenuGroup[]; detailTab: string };

const customerMenu: Menu = {
  section: 'Bireysel',
  detailTab: '/hesaplar',
  groups: [
    {
      label: 'Genel',
      items: [
        { to: '/', label: 'Özet', icon: <IconHome />, tab: 'Özet' },
        { to: '/hesaplar', label: 'Hesaplarım', icon: <IconCard />, tab: 'Hesaplar' },
      ],
    },
    {
      label: 'Para',
      items: [
        { action: 'sendMoney', label: 'Para gönder', icon: <IconSend size={17} />, tab: 'Gönder' },
        { to: '/toplu-transfer', label: 'Toplu transfer', icon: <IconBatch size={17} /> },
      ],
    },
    { label: 'Kayıtlar', items: [{ to: '/raporlar', label: 'Raporlar', icon: <IconChart />, tab: 'Raporlar' }] },
  ],
};

const adminMenu: Menu = {
  section: 'Yönetim',
  detailTab: '/yonetim/islemler',
  groups: [
    { label: 'Müşteriler', items: [{ to: '/yonetim/musteriler', label: 'Müşteriler', icon: <IconUsers />, tab: 'Müşteriler' }] },
    {
      label: 'Para',
      items: [
        { to: '/yonetim/islemler', label: 'İşlemler', icon: <IconClock />, tab: 'İşlemler' },
        { to: '/yonetim/toplu-transferler', label: 'Toplu transferler', icon: <IconBatch size={17} /> },
      ],
    },
    { label: 'Raporlar', items: [{ to: '/raporlar', label: 'Raporlar', icon: <IconChart />, tab: 'Raporlar' }] },
  ],
};

export const passwordItem: MenuLink = { to: '/sifre-degistir', label: 'Şifre değiştir', icon: <IconLock /> };

export function menuFor(role: string): Menu {
  return role === 'Admin' ? adminMenu : customerMenu;
}

const allItems = (menu: Menu) => [...menu.groups.flatMap((g) => g.items), passwordItem];

export const isLink = (item: MenuItem): item is MenuLink => 'to' in item;
export const itemKey = (item: MenuItem) => (isLink(item) ? item.to : item.action);

// The link whose path is the longest prefix of `pathname`.
function ownerOf(items: MenuItem[], pathname: string): MenuLink | undefined {
  return items
    .filter(isLink)
    .filter((i) => (i.to === '/' ? pathname === '/' : pathname === i.to || pathname.startsWith(`${i.to}/`)))
    .sort((a, b) => b.to.length - a.to.length)[0];
}

// Breadcrumb title: the menu item owning the path, else a known detail page.
export function pageTitle(menu: Menu, pathname: string): string | null {
  const owner = ownerOf(allItems(menu), pathname);
  if (owner) return owner.label;
  if (pathname.startsWith('/islemler/')) return 'İşlem detayı';
  return null;
}

// Phone navigation from the same menu: the tab items, and the rest for the "Menü" sheet.
export function phoneNav(menu: Menu): { tabs: MenuItem[]; more: MenuItem[] } {
  const items = allItems(menu);
  return { tabs: items.filter((i) => i.tab), more: items.filter((i) => !i.tab) };
}

// The menu item a phone highlights; a transaction detail falls under the menu's detail tab.
export function activeItem(menu: Menu, pathname: string): MenuLink | undefined {
  const items = allItems(menu);
  const owner = ownerOf(items, pathname);
  if (owner) return owner;
  if (pathname.startsWith('/islemler/')) return items.filter(isLink).find((i) => i.to === menu.detailTab);
  return undefined;
}
