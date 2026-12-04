import type { LayoutKind } from '../model/types';

/** Marca do System Mind: um núcleo ligado a quatro nós, em losango. */
export function Logo({ size = 22, animated = false }: { size?: number; animated?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className={animated ? 'logo-anim' : undefined}>
      <defs>
        <linearGradient id="sm-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6f7bff" />
          <stop offset="1" stopColor="#18b38b" />
        </linearGradient>
      </defs>
      <path d="M12 12L12 3.5M12 12L20.5 12M12 12L12 20.5M12 12L3.5 12" stroke="url(#sm-g)" strokeWidth="2" strokeLinecap="round" />
      <circle className="logo-core" cx="12" cy="12" r="4.2" fill="url(#sm-g)" />
      <circle className="logo-node" cx="12" cy="3.5" r="2.2" fill="#6f7bff" style={{ ['--i' as string]: 0 }} />
      <circle className="logo-node" cx="20.5" cy="12" r="2.2" fill="#3f97d6" style={{ ['--i' as string]: 1 }} />
      <circle className="logo-node" cx="12" cy="20.5" r="2.2" fill="#18b38b" style={{ ['--i' as string]: 2 }} />
      <circle className="logo-node" cx="3.5" cy="12" r="2.2" fill="#3f97d6" style={{ ['--i' as string]: 3 }} />
    </svg>
  );
}

const paths: Record<string, string> = {
  new: 'M5 3h9l5 5v13H5zM14 3v5h5M12 11v7M8.5 14.5h7',
  open: 'M3 6h6l2 2h10v11H3zM3 10h18',
  save: 'M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7',
  undo: 'M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2',
  redo: 'M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10h2',
  child: 'M4 6h7v5H4zM13 15h7v5h-7zM11 8.5h2.5v9H13',
  sibling: 'M4 4h8v5H4zM4 15h8v5H4zM8 9v6',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6',
  zoomIn: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5L21 21M10.5 8v5M8 10.5h5',
  zoomOut: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5L21 21M8 10.5h5',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  panel: 'M3 4h18v16H3zM15 4v16',
  collapse: 'M4 12h16',
  export: 'M12 15V3M7.5 7.5L12 3l4.5 4.5M5 13v7h14v-7',
  insert: 'M12 5v14M5 12h14',
  relation: 'M5 17C5 9 12 5 19 7M15.5 4.5L19 7l-2.5 3.5M3 17h4v3H3z',
  boundary: 'M7 4h10a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4zM8 10h8M8 14h5',
  summary: 'M14 4c3 0 2 8 5 8-3 0-2 8-5 8M4 6h6M4 12h6M4 18h6',
  floating: 'M4 15h8v5H4zM14 4h6v4h-6zM8 15c0-6 3-9 6-9',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 8.5h.01',
  mapview: 'M9.5 10h5v4h-5zM9.5 12H6M14.5 12H18M6 12c0-3-1-5-3-5M6 12c0 3-1 5-3 5M18 12c0-3 1-5 3-5M18 12c0 3 1 5 3 5',
  outline: 'M4 6h.01M8 6h12M7 12h.01M11 12h9M7 18h.01M11 18h9',
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5L21 21',
  focus: 'M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4',
  present: 'M3 4.5h18v12H3zM12 16.5V20M8 20h8M10.2 8v5l4-2.5z',
  chevron: 'M7 10l5 5 5-5',
  copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6',
  keyboard: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M17 10h.01M7 14h10',
  minus: 'M6 12h12',
};

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={paths[name]} />
    </svg>
  );
}

export function LayoutIcon({ kind }: { kind: LayoutKind }) {
  const box = (x: number, y: number, w = 10, h = 5, main = false) => (
    <rect x={x} y={y} width={w} height={h} rx="1.5" fill={main ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.3" />
  );
  const line = (d: string) => <path d={d} fill="none" stroke="currentColor" strokeWidth="1.3" />;
  let body: React.ReactNode;
  switch (kind) {
    case 'map':
      body = (
        <>
          {box(19, 13.5, 10, 5, true)}
          {line('M29 16 C33 16 33 8 37 8 M29 16 C33 16 33 24 37 24 M19 16 C15 16 15 8 11 8 M19 16 C15 16 15 24 11 24')}
          {box(37, 5.5)}
          {box(37, 21.5)}
          {box(1, 5.5)}
          {box(1, 21.5)}
        </>
      );
      break;
    case 'logic-right':
    case 'logic-left': {
      const flip = kind === 'logic-left';
      body = (
        <g transform={flip ? 'translate(48,0) scale(-1,1)' : undefined}>
          {box(2, 13.5, 10, 5, true)}
          {line('M12 16 C17 16 17 5 22 5 M12 16 H22 M12 16 C17 16 17 27 22 27')}
          {box(22, 2.5, 14)}
          {box(22, 13.5, 14)}
          {box(22, 24.5, 14)}
        </g>
      );
      break;
    }
    case 'bracket':
      body = (
        <>
          {box(2, 11, 12, 8, true)}
          {line('M14 15 H19 M24 4 H22 Q19 4 19 7 V23 Q19 26 22 26 H24 M19 15 H24')}
          {line('M26 4 H44 M26 15 H40 M26 26 H42')}
        </>
      );
      break;
    case 'org':
      body = (
        <>
          {box(17, 2, 14, 6, true)}
          {line('M24 8 V14 M8 14 H40 M8 14 V20 M24 14 V20 M40 14 V20')}
          {box(2, 20, 12, 6)}
          {box(18, 20, 12, 6)}
          {box(34, 20, 12, 6)}
        </>
      );
      break;
    default:
      body = (
        <>
          {box(4, 2, 16, 6, true)}
          {line('M9 8 V12.5 H16 M9 12 V22.5 H16')}
          {box(16, 10, 16, 5)}
          {box(16, 20, 16, 5)}
        </>
      );
  }
  return (
    <svg width="48" height="30" viewBox="0 0 48 30" aria-hidden>
      {body}
    </svg>
  );
}
