// Ícones de marcadores desenhados para o System Mind. Formato do id: "grupo:valor".

export interface MarkerGroup {
  id: string;
  label: string;
  values: { id: string; label: string }[];
}

const PRIORITY_COLORS = ['#e5484d', '#f76b15', '#f5b400', '#30a46c', '#3e63dd'];
const FLAG_COLORS: Record<string, string> = {
  red: '#e5484d', orange: '#f76b15', yellow: '#f5b400', green: '#30a46c', blue: '#3e63dd', purple: '#8e4ec6',
};
const FLAG_LABELS: Record<string, string> = {
  red: 'vermelha', orange: 'laranja', yellow: 'amarela', green: 'verde', blue: 'azul', purple: 'roxa',
};

export const MARKER_GROUPS: MarkerGroup[] = [
  { id: 'priority', label: 'Prioridade', values: [1, 2, 3, 4, 5].map((n) => ({ id: `priority:${n}`, label: `Prioridade ${n}` })) },
  {
    id: 'progress',
    label: 'Progresso',
    values: [0, 25, 50, 75, 100].map((n) => ({ id: `progress:${n}`, label: n === 100 ? 'Concluído' : `${n}%` })),
  },
  { id: 'flag', label: 'Bandeira', values: Object.keys(FLAG_COLORS).map((c) => ({ id: `flag:${c}`, label: `Bandeira ${FLAG_LABELS[c]}` })) },
  {
    id: 'symbol',
    label: 'Símbolo',
    values: [
      { id: 'symbol:check', label: 'Feito' },
      { id: 'symbol:cross', label: 'Cancelado' },
      { id: 'symbol:question', label: 'Dúvida' },
      { id: 'symbol:alert', label: 'Atenção' },
      { id: 'symbol:star', label: 'Destaque' },
      { id: 'symbol:idea', label: 'Ideia' },
    ],
  },
];

export function MarkerIcon({ marker, size }: { marker: string; size: number }) {
  const [group, value] = marker.split(':');
  const common = { width: size, height: size, viewBox: '0 0 20 20', 'aria-hidden': true } as const;

  if (group === 'priority') {
    const n = Number(value);
    return (
      <svg {...common}>
        <circle cx="10" cy="10" r="9" fill={PRIORITY_COLORS[n - 1] ?? '#888'} />
        <text x="10" y="14.2" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff" fontFamily="system-ui, sans-serif">
          {n}
        </text>
      </svg>
    );
  }
  if (group === 'progress') {
    const p = Number(value) / 100;
    const a = p * Math.PI * 2 - Math.PI / 2;
    const x = 10 + 7 * Math.cos(a);
    const y = 10 + 7 * Math.sin(a);
    return (
      <svg {...common}>
        <circle cx="10" cy="10" r="9" fill="#fff" stroke="#30a46c" strokeWidth="1.6" />
        {p >= 1 ? (
          <>
            <circle cx="10" cy="10" r="7" fill="#30a46c" />
            <path d="M6.2 10.2l2.5 2.5 5-5.2" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : p > 0 ? (
          <path d={`M10 10 V3 A7 7 0 ${p > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`} fill="#30a46c" />
        ) : null}
      </svg>
    );
  }
  if (group === 'flag') {
    const c = FLAG_COLORS[value] ?? '#888';
    return (
      <svg {...common}>
        <path d="M5 2.5v15" stroke="#5a5d6b" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M5.8 3.2h10l-2.6 3.6 2.6 3.6h-10z" fill={c} />
      </svg>
    );
  }
  switch (value) {
    case 'check':
      return (
        <svg {...common}>
          <rect x="1" y="1" width="18" height="18" rx="5" fill="#30a46c" />
          <path d="M5.5 10.3l3 3 6-6.4" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'cross':
      return (
        <svg {...common}>
          <rect x="1" y="1" width="18" height="18" rx="5" fill="#e5484d" />
          <path d="M6.5 6.5l7 7M13.5 6.5l-7 7" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'question':
      return (
        <svg {...common}>
          <circle cx="10" cy="10" r="9" fill="#3e63dd" />
          <path d="M7.4 7.6a2.7 2.7 0 1 1 3.8 2.5c-.8.4-1.2.9-1.2 1.8" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <circle cx="10" cy="14.6" r="1.2" fill="#fff" />
        </svg>
      );
    case 'alert':
      return (
        <svg {...common}>
          <path d="M10 1.8l8.6 15.4H1.4z" fill="#f5b400" strokeLinejoin="round" />
          <path d="M10 7.2v4.6" stroke="#3b2a00" strokeWidth="2" strokeLinecap="round" />
          <circle cx="10" cy="14.4" r="1.15" fill="#3b2a00" />
        </svg>
      );
    case 'star':
      return (
        <svg {...common}>
          <path d="M10 1.6l2.5 5.3 5.8.7-4.3 4 1.1 5.8L10 14.6l-5.1 2.8 1.1-5.8-4.3-4 5.8-.7z" fill="#f5b400" />
        </svg>
      );
    case 'idea':
      return (
        <svg {...common}>
          <path d="M10 2a5.6 5.6 0 0 0-3.4 10c.6.5 1 1.2 1 2h4.8c0-.8.4-1.5 1-2A5.6 5.6 0 0 0 10 2z" fill="#ffd04d" />
          <rect x="7.6" y="15" width="4.8" height="2.8" rx="1" fill="#8a8f9e" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="10" cy="10" r="8" fill="#888" />
        </svg>
      );
  }
}

export function NoteIcon({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden>
      <rect x="3" y="2" width="14" height="16" rx="2.5" fill="none" stroke={color} strokeWidth="1.6" />
      <path d="M6.5 7h7M6.5 10h7M6.5 13h4.5" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Elo de corrente: indica que o tópico tem um link. */
export function LinkIcon({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden>
      <path
        d="M8.6 11.4a3.2 3.2 0 0 0 4.5 0l2.6-2.6a3.2 3.2 0 0 0-4.5-4.5l-1 1M11.4 8.6a3.2 3.2 0 0 0-4.5 0l-2.6 2.6a3.2 3.2 0 0 0 4.5 4.5l1-1"
        fill="none"
        stroke={color}
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}
