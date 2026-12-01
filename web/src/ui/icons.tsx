import type { ReactNode } from 'react';

// Stroke icons on a 24-unit grid; always decorative.
function Svg({ size = 16, children }: { size?: number; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

type IconProps = { size?: number };

export const IconChevron = ({ size = 16 }: IconProps) => (
  <Svg size={size}>
    <path d="M6 9l6 6 6-6" />
  </Svg>
);

export const IconCheck = ({ size = 16 }: IconProps) => (
  <Svg size={size}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);

export const IconClose = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);

export const IconOk = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12.5l2.8 2.8L16 10" />
  </Svg>
);

export const IconWarn = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5.5M12 16.5v.01" />
  </Svg>
);

export const IconHome = ({ size = 17 }: IconProps) => (
  <Svg size={size}>
    <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
  </Svg>
);

export const IconCard = ({ size = 17 }: IconProps) => (
  <Svg size={size}>
    <rect x="3" y="6" width="18" height="13" rx="2" />
    <path d="M3 10h18" />
  </Svg>
);

export const IconArrow = ({ size = 17 }: IconProps) => (
  <Svg size={size}>
    <path d="M4 12h14M13 6l6 6-6 6" />
  </Svg>
);

export const IconRows = ({ size = 17 }: IconProps) => (
  <Svg size={size}>
    <path d="M4 7h10M4 12h14M4 17h8" />
  </Svg>
);

export const IconClock = ({ size = 17 }: IconProps) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8v4l3 2" />
  </Svg>
);

export const IconChart = ({ size = 17 }: IconProps) => (
  <Svg size={size}>
    <path d="M5 20V10M12 20V4M19 20v-7" />
  </Svg>
);

export const IconUsers = ({ size = 17 }: IconProps) => (
  <Svg size={size}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.7.7 2.9 2.4 3.5 5.2" />
  </Svg>
);

export const IconLock = ({ size = 17 }: IconProps) => (
  <Svg size={size}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Svg>
);

export const IconMenu = ({ size = 17 }: IconProps) => (
  <Svg size={size}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Svg>
);

export const IconCopy = ({ size = 14 }: IconProps) => (
  <Svg size={size}>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
  </Svg>
);

export const IconCalendar = ({ size = 16 }: IconProps) => (
  <Svg size={size}>
    <rect x="3.5" y="5" width="17" height="15" rx="2" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </Svg>
);

export const IconLeft = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <path d="M15 6l-6 6 6 6" />
  </Svg>
);

export const IconRight = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <path d="M9 6l6 6-6 6" />
  </Svg>
);

// Money flow: out (↗), in (↙), cash in and out, between accounts.
export const IconSend = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <path d="M7 17 17 7M8 7h9v9" />
  </Svg>
);

export const IconReceive = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <path d="M17 7 7 17M16 17H7V8" />
  </Svg>
);

export const IconDeposit = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
  </Svg>
);

export const IconWithdraw = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <path d="M12 20V9M7 14l5-5 5 5M5 4h14" />
  </Svg>
);

export const IconSwap = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4" />
  </Svg>
);

export const IconBatch = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <path d="M4 6h16M4 12h16M4 18h10M17 16l2 2-2 2" />
  </Svg>
);

export const IconPlus = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const IconFilter = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <path d="M4 6h16M7 12h10M10 18h4" />
  </Svg>
);

export const IconDownload = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
  </Svg>
);

export const IconPrint = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <path d="M7 9V3h10v6" />
    <rect x="4" y="9" width="16" height="8" rx="2" />
    <path d="M7 14h10v7H7z" />
  </Svg>
);

export const IconLogout = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />
  </Svg>
);

export const IconCash = ({ size = 18 }: IconProps) => (
  <Svg size={size}>
    <rect x="3" y="6" width="18" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.5" />
  </Svg>
);
