import {
  ArrowDownLeft,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  ArrowUpRight,
  Banknote,
  Calendar,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CirclePause,
  CirclePlay,
  Clock,
  Copy,
  Download,
  House,
  Layers,
  Lock,
  LogOut,
  Menu,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
  TriangleAlert,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';

type IconProps = { size?: number };

// Lucide icons with one stroke weight; always decorative (the control carries the name).
function icon(Lucide: LucideIcon, defaultSize: number) {
  return function Icon({ size = defaultSize }: IconProps) {
    return <Lucide size={size} strokeWidth={1.8} aria-hidden="true" focusable="false" />;
  };
}

export const IconChevron = icon(ChevronDown, 16);
export const IconCheck = icon(Check, 16);
export const IconClose = icon(X, 18);
export const IconSearch = icon(Search, 16);
export const IconOk = icon(CircleCheck, 18);
export const IconWarn = icon(TriangleAlert, 18);
export const IconHome = icon(House, 17);
export const IconCard = icon(Wallet, 17);
export const IconClock = icon(Clock, 17);
export const IconChart = icon(ChartColumn, 17);
export const IconUsers = icon(Users, 17);
export const IconLock = icon(Lock, 17);
export const IconMenu = icon(Menu, 17);
export const IconCopy = icon(Copy, 14);
export const IconCalendar = icon(Calendar, 16);
export const IconLeft = icon(ChevronLeft, 18);
export const IconRight = icon(ChevronRight, 18);
export const IconSend = icon(ArrowUpRight, 18);
export const IconReceive = icon(ArrowDownLeft, 18);
export const IconDeposit = icon(ArrowDownToLine, 18);
export const IconWithdraw = icon(ArrowUpFromLine, 18);
export const IconSwap = icon(ArrowLeftRight, 18);
export const IconBatch = icon(Layers, 18);
export const IconPlus = icon(Plus, 18);
export const IconFilter = icon(SlidersHorizontal, 18);
export const IconDownload = icon(Download, 18);
export const IconPrint = icon(Printer, 18);
export const IconLogout = icon(LogOut, 18);
export const IconCash = icon(Banknote, 18);
export const IconPause = icon(CirclePause, 16);
export const IconResume = icon(CirclePlay, 16);
