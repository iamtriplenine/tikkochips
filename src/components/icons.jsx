const base = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
}

const make = (children) =>
  function Icon(props) {
    return (
      <svg {...base} {...props}>
        {children}
      </svg>
    )
  }

export const HomeIcon = make(
  <>
    <path d="M3 11.5 12 4l9 7.5" />
    <path d="M5.5 10v9.5h13V10" />
    <path d="M10 19.5v-5h4v5" />
  </>,
)
export const InvestIcon = make(
  <>
    <path d="M3 17l6-6 4 4 8-8" />
    <path d="M15 7h6v6" />
  </>,
)
export const WalletIcon = make(
  <>
    <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H18a2 2 0 0 1 2 2v1" />
    <path d="M3 7.5V17a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2H5.5" />
    <circle cx="16.5" cy="13.5" r="1" />
  </>,
)
export const TeamIcon = make(
  <>
    <circle cx="9" cy="8.5" r="3.2" />
    <path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5" />
    <path d="M15.5 5.6a3.2 3.2 0 0 1 0 5.8" />
    <path d="M17.5 14.7c2 .5 3.2 2.2 3.5 4.8" />
  </>,
)
export const UserIcon = make(
  <>
    <circle cx="12" cy="8" r="3.6" />
    <path d="M4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5" />
  </>,
)
export const ChevronIcon = make(<path d="M9 6l6 6-6 6" />)
export const BellIcon = make(
  <>
    <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z" />
    <path d="M10 20.5a2 2 0 0 0 4 0" />
  </>,
)
export const TrendIcon = make(
  <>
    <path d="M4 16l5-5 4 4 7-8" />
    <path d="M15 7h5v5" />
  </>,
)
export const CoinsIcon = make(
  <>
    <ellipse cx="9" cy="7" rx="5.5" ry="2.5" />
    <path d="M3.5 7v5c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V7" />
    <path d="M14.5 10.5c3 0 6 1 6 2.5v4c0 1.4-2.5 2.5-5.5 2.5-1.8 0-3.4-.4-4.4-1" />
  </>,
)
export const PercentIcon = make(
  <>
    <path d="M19 5L5 19" />
    <circle cx="7" cy="7" r="2.2" />
    <circle cx="17" cy="17" r="2.2" />
  </>,
)
export const ChipIcon = make(
  <>
    <path d="M3.5 14c1.6-6 6-9 10-9 4 0 7 2.4 7 6 0 4.6-3.6 8-8.5 8-3.4 0-6.2-1.4-8.5-5z" />
    <path d="M8 13.5c2 1.4 3.6-.6 5.5.4s3.6-.8 5-.2" />
  </>,
)
export const ArrowRightIcon = make(
  <>
    <path d="M5 12h14" />
    <path d="M13 6l6 6-6 6" />
  </>,
)
export const PlusIcon = make(
  <>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </>,
)
export const CloseIcon = make(
  <>
    <path d="M6 6l12 12" />
    <path d="M18 6L6 18" />
  </>,
)
export const TrashIcon = make(
  <>
    <path d="M4 7h16" />
    <path d="M9 7V4.5h6V7" />
    <path d="M6.5 7l1 12.5h9l1-12.5" />
  </>,
)
export const ImageIcon = make(
  <>
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5" />
  </>,
)
export const CopyIcon = make(
  <>
    <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
    <path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5" />
  </>,
)
export const ShareIcon = make(
  <>
    <circle cx="18" cy="5.5" r="2.5" />
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="18.5" r="2.5" />
    <path d="M8.2 10.8l7.6-4" />
    <path d="M8.2 13.2l7.6 4" />
  </>,
)
export const RechargeIcon = make(
  <>
    <path d="M12 4v11" />
    <path d="M7.5 10.5L12 15l4.5-4.5" />
    <path d="M5 19.5h14" />
  </>,
)
export const WithdrawIcon = make(
  <>
    <path d="M12 15V4" />
    <path d="M7.5 8.5L12 4l4.5 4.5" />
    <path d="M5 19.5h14" />
  </>,
)
export const TrophyIcon = make(
  <>
    <path d="M8 4h8v5a4 4 0 0 1-8 0V4z" />
    <path d="M8 6H5v1a3 3 0 0 0 3 3" />
    <path d="M16 6h3v1a3 3 0 0 1-3 3" />
    <path d="M12 13v4" />
    <path d="M10 17h4v3h-4z" />
    <path d="M8.5 20h7" />
  </>,
)
export const GiftIcon = make(
  <>
    <rect x="4" y="9" width="16" height="11" rx="2" />
    <path d="M3 9h18" />
    <path d="M12 9v11" />
    <path d="M12 9c-1.5-3.5-5.5-4-5.5-1.5S10 9 12 9z" />
    <path d="M12 9c1.5-3.5 5.5-4 5.5-1.5S14 9 12 9z" />
  </>,
)
export const ChartIcon = make(
  <>
    <path d="M4 20h16" />
    <path d="M7 16v-4" />
    <path d="M12 16V7" />
    <path d="M17 16v-6" />
  </>,
)
export const BoxIcon = make(
  <>
    <path d="M4 8l8-4 8 4v8l-8 4-8-4z" />
    <path d="M4 8l8 4 8-4" />
    <path d="M12 12v8" />
  </>,
)
export const PhoneIcon = make(
  <>
    <rect x="6.5" y="3" width="11" height="18" rx="2.5" />
    <path d="M10.5 17.5h3" />
  </>,
)
export const BitcoinIcon = make(
  <>
    <path d="M8 6h5.5a3 3 0 0 1 0 6H8z" />
    <path d="M8 12h6.5a3 3 0 0 1 0 6H8z" />
    <path d="M8 4v16" />
    <path d="M10.5 4v2M13 4v2M10.5 18v2M13 18v2" />
  </>,
)
export const UploadIcon = make(
  <>
    <path d="M12 15V5" />
    <path d="M8 9l4-4 4 4" />
    <path d="M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15" />
  </>,
)
export const CheckIcon = make(<path d="M5 12.5l4.5 4.5L19 7.5" />)
export const ClockIcon = make(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </>,
)
export const SettingsIcon = make(
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
  </>,
)
export const LockIcon = make(
  <>
    <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
    <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
  </>,
)
export const CameraIcon = make(
  <>
    <path d="M4 8.5A2 2 0 0 1 6 6.5h2l1.5-2h5l1.5 2h2a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
    <circle cx="12" cy="13" r="3.5" />
  </>,
)
export const KeyIcon = make(
  <>
    <circle cx="8" cy="15" r="4" />
    <path d="M11 12l8-8" />
    <path d="M16 7l2.5 2.5" />
  </>,
)
export const LogoutIcon = make(
  <>
    <path d="M14 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H14" />
    <path d="M10 12h10" />
    <path d="M16.5 8.5L20 12l-3.5 3.5" />
  </>,
)
export const CalendarIcon = make(
  <>
    <rect x="4" y="5.5" width="16" height="14.5" rx="2.5" />
    <path d="M4 10h16" />
    <path d="M8.5 3.5v4M15.5 3.5v4" />
  </>,
)
export const ChatIcon = make(
  <>
    <path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z" />
    <path d="M8.5 11h.01M12 11h.01M15.5 11h.01" />
  </>,
)
