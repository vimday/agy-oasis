interface IconProps {
  size?: number;
  class?: string;
}

let markSeq = 0;

const baseProps = (size: number, cls?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': '1.45',
  'stroke-linecap': 'round' as const,
  'stroke-linejoin': 'round' as const,
  'aria-hidden': 'true' as const,
  class: cls,
});

// Minimalist OASIS Open Cosmos "O" + Orbital Arc + Satellite Dot (Ready Player One virtual universe motif).
export function Horizon({ color, idPrefix }: { color?: string; idPrefix?: string }) {
  const uid = idPrefix ?? `om${++markSeq}`;
  const ringId = `${uid}-r`;
  const endCol = color && color.startsWith('#') ? color : '#A78BFA';
  return (
    <g stroke-linecap="round" stroke-linejoin="round" fill="none">
      <defs>
        <linearGradient id={ringId} x1="12%" y1="82%" x2="88%" y2="18%">
          <stop offset="0%" stop-color="#22D3EE" />
          <stop offset="55%" stop-color="#60A5FA" />
          <stop offset="100%" stop-color={endCol} />
        </linearGradient>
      </defs>
      <path d="M19.8 10.2a8 8 0 1 1-4.8-5.6" stroke={`url(#${ringId})`} stroke-width="1.95" />
      <path d="M4.2 15.6C7 16.5 11.4 15.3 15.2 13c2.5-1.5 4.2-3.2 4.9-4.5" stroke={`url(#${ringId})`} stroke-width="1.85" />
      <circle cx="18.4" cy="5.6" r="1.5" fill="#67E8F9" />
    </g>
  );
}

export function OasisMark({ size = 18 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ filter: 'drop-shadow(0 0 3px rgba(56,189,248,0.28))' }}
    >
      <Horizon />
    </svg>
  );
}

export function IconOrbit({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <circle cx="8" cy="8" r="2.6" />
      <ellipse cx="8" cy="8" rx="6.3" ry="3" transform="rotate(-26 8 8)" />
    </svg>
  );
}

export function IconChart({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M2.2 12.8H13.8" />
      <path d="M3.2 10.2L6.2 6.6L9.1 8.6L12.8 3.8" />
      <circle cx="12.8" cy="3.8" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconPalette({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <circle cx="8" cy="8" r="6" />
      <circle cx="6.1" cy="6.2" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="9.9" cy="6.2" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="6.2" cy="9.8" r="0.9" fill="currentColor" stroke="none" />
      <path d="M10.2 9.2A1.4 1.4 0 1 1 11.6 10.6" />
    </svg>
  );
}

export function IconSliders({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M2.5 4.2H13.5M2.5 8H13.5M2.5 11.8H13.5" />
      <circle cx="5.5" cy="4.2" r="1.4" fill="var(--oasis-s2)" />
      <circle cx="10.5" cy="8" r="1.4" fill="var(--oasis-s2)" />
      <circle cx="6.8" cy="11.8" r="1.4" fill="var(--oasis-s2)" />
    </svg>
  );
}

export function IconVolume({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M2.5 6.2H5.2L8.4 3.5V12.5L5.2 9.8H2.5Z" />
      <path d="M10.8 5.6A3.4 3.4 0 0 1 10.8 10.4" />
      <path d="M12.7 3.8A5.8 5.8 0 0 1 12.7 12.2" />
    </svg>
  );
}

export function IconMute({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M2.5 6.2H5.2L8.4 3.5V12.5L5.2 9.8H2.5Z" />
      <path d="M10.8 6L14 9.8M14 6L10.8 9.8" />
    </svg>
  );
}

export function IconCompact({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M3 3.2L6.5 6.7M6.5 6.7H3.8M6.5 6.7V4" />
      <path d="M13 12.8L9.5 9.3M9.5 9.3H12.2M9.5 9.3V12" />
      <path d="M3 12.8L6.5 9.3M13 3.2L9.5 6.7" />
    </svg>
  );
}

export function IconSpark({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M8 2.2L9.4 6.6L13.8 8L9.4 9.4L8 13.8L6.6 9.4L2.2 8L6.6 6.6Z" />
    </svg>
  );
}

export function IconKey({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <circle cx="5.4" cy="8" r="2.7" />
      <path d="M8.1 8H13.8M11.6 8V10.1M13.4 8V9.6" />
    </svg>
  );
}

export function IconGlobe({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <circle cx="8" cy="8" r="5.8" />
      <path d="M2.5 8H13.5M8 2.2C9.8 4 9.8 12 8 13.8M8 2.2C6.2 4 6.2 12 8 13.8" />
    </svg>
  );
}

export function IconSync({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M13 6.2A5.3 5.3 0 0 0 3.7 4.8M3 9.8A5.3 5.3 0 0 0 12.3 11.2" />
      <path d="M13.2 3.4V6.4H10.2M2.8 12.6V9.6H5.8" />
    </svg>
  );
}

export function IconCpu({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <rect x="4.6" y="4.6" width="6.8" height="6.8" rx="1.2" />
      <path d="M6.4 2.2V4.6M9.6 2.2V4.6M6.4 11.4V13.8M9.6 11.4V13.8M2.2 6.4H4.6M2.2 9.6H4.6M11.4 6.4H13.8M11.4 9.6H13.8" />
    </svg>
  );
}

export function IconFile({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M4 2.4H9.4L12.4 5.4V13.6H4Z" />
      <path d="M9.4 2.4V5.4H12.4M6 8.5H10.4M6 11H9" />
    </svg>
  );
}

export function IconHeart({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M2.2 8.2H4.8L6.5 4.4L9 11.4L10.8 7.5H13.8" />
    </svg>
  );
}

export function IconDownload({ size = 13, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M8 2.5V10.2M5.2 7.6L8 10.4L10.8 7.6M2.8 13H13.2" />
    </svg>
  );
}

export function IconUpload({ size = 13, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M8 10.5V2.8M5.2 5.4L8 2.6L10.8 5.4M2.8 13H13.2" />
    </svg>
  );
}

export function IconTrash({ size = 13, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M3.2 4.5H12.8M6 4.5V3H10V4.5M4.5 4.5L5.1 13H10.9L11.5 4.5" />
    </svg>
  );
}

export function IconPlay({ size = 13, class: cls }: IconProps) {
  return (
    <svg {...baseProps(size, cls)}>
      <path d="M4.5 3.2L12.5 8L4.5 12.8Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconPack({ size = 16 }: IconProps) {
  return <svg {...baseProps(size)}>
    <path d="M8 1.4 14 4.6v6.8L8 14.6l-6-3.2V4.6L8 1.4Zm-6 3.2L8 8l6-3.4M8 8v6.6M5 3l6 3.3" />
  </svg>;
}

export function IconRules({ size = 16 }: IconProps) {
  return <svg {...baseProps(size)}>
    <rect x="1.8" y="1.8" width="4.5" height="4.5" rx="1.2" />
    <rect x="9.7" y="9.7" width="4.5" height="4.5" rx="1.2" />
    <path d="M4 6.4V10a2 2 0 0 0 2 2h3.7M10 4h3m-1.5-1.5v3" />
  </svg>;
}

export function IconPane({ size = 16 }: IconProps) {
  return <svg {...baseProps(size)}>
    <rect x="1.5" y="2.5" width="13" height="11" rx="2" /><path d="M9.6 2.5v11" />
  </svg>;
}

export function IconExpand({ size = 16 }: IconProps) {
  return <svg {...baseProps(size)}><path d="M9 2.5h4.5V7m0-4.5L9 7M7 13.5H2.5V9m0 4.5L7 9" /></svg>;
}

export function IconClose({ size = 16 }: IconProps) {
  return <svg {...baseProps(size)}><path d="m3.5 3.5 9 9m0-9-9 9" /></svg>;
}
