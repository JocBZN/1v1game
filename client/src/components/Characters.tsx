import type { ReactNode } from 'react';

/**
 * The 12 Premium characters (ids `char-*` in server/src/icons.ts). Flat SVG faces on a round
 * background, drawn in a 100×100 box with the site palette plus a few natural colours.
 */

const INK = '#2f2b45';
const CREAM = '#ffeecc';

const eyes = (y: number, dx = 14, r = 5.5) => (
  <>
    <circle cx={50 - dx} cy={y} r={r} fill={INK} />
    <circle cx={50 + dx} cy={y} r={r} fill={INK} />
    <circle cx={50 - dx + 1.8} cy={y - 1.8} r={r * 0.35} fill="#fff" />
    <circle cx={50 + dx + 1.8} cy={y - 1.8} r={r * 0.35} fill="#fff" />
  </>
);
const smile = (y: number, w = 10) => <path d={`M${50 - w},${y} Q50,${y + w * 0.8} ${50 + w},${y}`} fill="none" stroke={INK} strokeWidth={3.2} strokeLinecap="round" />;
const blush = (y: number, dx = 24) => (
  <>
    <ellipse cx={50 - dx} cy={y} rx={6} ry={3.5} fill="#ff6973" opacity={0.45} />
    <ellipse cx={50 + dx} cy={y} rx={6} ry={3.5} fill="#ff6973" opacity={0.45} />
  </>
);

const CHARACTERS: Record<string, { bg: string; draw: ReactNode }> = {
  'char-fox': {
    bg: '#15788c',
    draw: (
      <>
        <path d="M18,22 L36,40 L24,48 Z M82,22 L64,40 L76,48 Z" fill="#f08a3c" />
        <path d="M22,27 L32,39 L26,43 Z M78,27 L68,39 L74,43 Z" fill={CREAM} />
        <path d="M20,44 Q50,22 80,44 Q78,72 50,86 Q22,72 20,44 Z" fill="#f08a3c" />
        <path d="M24,56 Q36,62 50,86 Q64,62 76,56 Q66,80 50,86 Q34,80 24,56 Z" fill={CREAM} />
        {eyes(54, 13, 5)}
        <ellipse cx={50} cy={72} rx={5} ry={4} fill={INK} />
      </>
    ),
  },
  'char-cat': {
    bg: '#ffb0a3',
    draw: (
      <>
        <path d="M20,20 L38,36 L22,46 Z M80,20 L62,36 L78,46 Z" fill="#7b7790" />
        <path d="M24,26 L33,35 L26,40 Z M76,26 L67,35 L74,40 Z" fill="#ffb0a3" />
        <circle cx={50} cy={56} r={31} fill="#7b7790" />
        {eyes(52, 13, 5.5)}
        <path d="M46,62 L54,62 L50,67 Z" fill="#ff6973" />
        <path d="M50,67 Q45,72 41,69 M50,67 Q55,72 59,69" fill="none" stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
        <path d="M16,60 L32,62 M16,68 L32,66 M84,60 L68,62 M84,68 L68,66" stroke={CREAM} strokeWidth={2} strokeLinecap="round" />
      </>
    ),
  },
  'char-robot': {
    bg: '#46425e',
    draw: (
      <>
        <line x1={50} y1={14} x2={50} y2={26} stroke="#b9c3cf" strokeWidth={3} />
        <circle cx={50} cy={12} r={4.5} fill="#ff6973" />
        <rect x={22} y={26} width={56} height={50} rx={12} fill="#b9c3cf" />
        <rect x={14} y={44} width={8} height={16} rx={3} fill="#8e99a8" />
        <rect x={78} y={44} width={8} height={16} rx={3} fill="#8e99a8" />
        <rect x={29} y={36} width={42} height={18} rx={9} fill={INK} />
        <circle cx={40} cy={45} r={5} fill="#00b9be" />
        <circle cx={60} cy={45} r={5} fill="#00b9be" />
        <rect x={34} y={62} width={32} height={7} rx={3.5} fill={INK} />
        <path d="M40,62 V69 M47,62 V69 M54,62 V69 M61,62 V69" stroke="#b9c3cf" strokeWidth={1.6} />
      </>
    ),
  },
  'char-ninja': {
    bg: '#ff6973',
    draw: (
      <>
        <circle cx={50} cy={52} r={32} fill={INK} />
        <rect x={22} y={40} width={56} height={18} rx={9} fill={CREAM} />
        <path d="M30,49 Q38,43 44,49 M56,49 Q62,43 70,49" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
        <rect x={18} y={28} width={64} height={8} rx={4} fill="#ff6973" />
        <path d="M80,32 Q92,30 94,20 M80,34 Q94,38 96,30" fill="none" stroke="#ff6973" strokeWidth={4} strokeLinecap="round" />
      </>
    ),
  },
  'char-astro': {
    bg: '#2f2b45',
    draw: (
      <>
        <circle cx={22} cy={22} r={1.6} fill={CREAM} />
        <circle cx={80} cy={18} r={1.2} fill={CREAM} />
        <circle cx={84} cy={80} r={1.4} fill={CREAM} />
        <circle cx={50} cy={52} r={33} fill="#f4f1ea" />
        <rect x={26} y={36} width={48} height={32} rx={16} fill="#15788c" />
        <path d="M32,44 Q40,38 50,40" fill="none" stroke="#d2f0ef" strokeWidth={4} strokeLinecap="round" opacity={0.8} />
        <circle cx={66} cy={58} r={3} fill="#d2f0ef" opacity={0.7} />
        <rect x={14} y={46} width={8} height={14} rx={3} fill="#ffb0a3" />
        <rect x={78} y={46} width={8} height={14} rx={3} fill="#ffb0a3" />
      </>
    ),
  },
  'char-owl': {
    bg: '#00b9be',
    draw: (
      <>
        <path d="M22,26 L34,36 L26,40 Z M78,26 L66,36 L74,40 Z" fill="#8a5a3c" />
        <ellipse cx={50} cy={56} rx={30} ry={32} fill="#8a5a3c" />
        <ellipse cx={50} cy={66} rx={18} ry={18} fill="#c9a27e" />
        <circle cx={37} cy={48} r={12} fill={CREAM} />
        <circle cx={63} cy={48} r={12} fill={CREAM} />
        <circle cx={38} cy={49} r={6} fill={INK} />
        <circle cx={62} cy={49} r={6} fill={INK} />
        <circle cx={40} cy={47} r={2} fill="#fff" />
        <circle cx={64} cy={47} r={2} fill="#fff" />
        <path d="M45,58 L55,58 L50,66 Z" fill="#f0a23c" />
      </>
    ),
  },
  'char-dino': {
    bg: '#ffeecc',
    draw: (
      <>
        <path d="M30,26 L36,14 L42,24 L50,10 L58,24 L64,14 L70,26 Z" fill="#15788c" />
        <path d="M20,50 Q20,22 50,22 Q80,22 80,50 L80,66 Q80,84 50,84 Q20,84 20,66 Z" fill="#3fae6a" />
        <ellipse cx={50} cy={70} rx={24} ry={12} fill="#7ccf96" />
        {eyes(44, 15, 6)}
        <circle cx={44} cy={66} r={2} fill={INK} />
        <circle cx={56} cy={66} r={2} fill={INK} />
        <path d="M36,76 L40,72 L44,76 L48,72 L52,76 L56,72 L60,76 L64,72" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinejoin="round" />
      </>
    ),
  },
  'char-alien': {
    bg: '#46425e',
    draw: (
      <>
        <path d="M36,24 Q30,12 24,10 M64,24 Q70,12 76,10" fill="none" stroke="#7ccf96" strokeWidth={3} strokeLinecap="round" />
        <circle cx={24} cy={10} r={4} fill="#ffb0a3" />
        <circle cx={76} cy={10} r={4} fill="#ffb0a3" />
        <path d="M50,20 Q82,20 80,50 Q78,80 50,88 Q22,80 20,50 Q18,20 50,20 Z" fill="#7ccf96" />
        <path d="M26,50 Q32,38 44,48 Q40,62 30,58 Z M74,50 Q68,38 56,48 Q60,62 70,58 Z" fill={INK} />
        <circle cx={34} cy={47} r={2.2} fill="#fff" />
        <circle cx={66} cy={47} r={2.2} fill="#fff" />
        <path d="M44,72 Q50,76 56,72" fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
      </>
    ),
  },
  'char-bear': {
    bg: '#d2f0ef',
    draw: (
      <>
        <circle cx={26} cy={28} r={12} fill="#9a6a45" />
        <circle cx={74} cy={28} r={12} fill="#9a6a45" />
        <circle cx={26} cy={28} r={6} fill="#c9a27e" />
        <circle cx={74} cy={28} r={6} fill="#c9a27e" />
        <circle cx={50} cy={54} r={32} fill="#9a6a45" />
        <ellipse cx={50} cy={66} rx={15} ry={12} fill="#c9a27e" />
        {eyes(48, 13, 5)}
        <ellipse cx={50} cy={61} rx={5.5} ry={4} fill={INK} />
        {smile(68, 6)}
      </>
    ),
  },
  'char-bunny': {
    bg: '#15788c',
    draw: (
      <>
        <ellipse cx={36} cy={22} rx={8} ry={20} fill="#f7f3ec" />
        <ellipse cx={64} cy={22} rx={8} ry={20} fill="#f7f3ec" />
        <ellipse cx={36} cy={22} rx={4} ry={14} fill="#ffb0a3" />
        <ellipse cx={64} cy={22} rx={4} ry={14} fill="#ffb0a3" />
        <circle cx={50} cy={58} r={29} fill="#f7f3ec" />
        {eyes(54, 12, 5)}
        {blush(64, 20)}
        <path d="M46,62 L54,62 L50,66 Z" fill="#ff6973" />
        <rect x={45} y={68} width={10} height={8} rx={2} fill="#fff" stroke={INK} strokeWidth={1.4} />
        <line x1={50} y1={68} x2={50} y2={76} stroke={INK} strokeWidth={1.4} />
      </>
    ),
  },
  'char-ghost': {
    bg: '#ff6973',
    draw: (
      <>
        <path d="M24,50 Q24,20 50,20 Q76,20 76,50 L76,82 L68,76 L60,84 L50,76 L40,84 L32,76 L24,82 Z" fill="#fbf8f2" />
        <ellipse cx={40} cy={48} rx={5} ry={7} fill={INK} />
        <ellipse cx={60} cy={48} rx={5} ry={7} fill={INK} />
        {blush(58, 16)}
        <ellipse cx={50} cy={62} rx={5} ry={4} fill={INK} />
      </>
    ),
  },
  'char-dragon': {
    bg: '#ffeecc',
    draw: (
      <>
        <path d="M28,30 L18,10 L38,24 Z M72,30 L82,10 L62,24 Z" fill="#f0c45a" />
        <path d="M20,50 Q20,24 50,24 Q80,24 80,50 L76,74 Q64,88 50,88 Q36,88 24,74 Z" fill="#e2504f" />
        <path d="M34,64 Q50,58 66,64 L64,80 Q50,90 36,80 Z" fill="#ff9d8a" />
        <ellipse cx={37} cy={46} rx={7} ry={6} fill="#f0c45a" />
        <ellipse cx={63} cy={46} rx={7} ry={6} fill="#f0c45a" />
        <rect x={35.5} y={41} width={3} height={10} rx={1.5} fill={INK} />
        <rect x={61.5} y={41} width={3} height={10} rx={1.5} fill={INK} />
        <circle cx={44} cy={70} r={2.2} fill={INK} />
        <circle cx={56} cy={70} r={2.2} fill={INK} />
        <path d="M70,78 Q86,74 90,82 Q84,84 80,80 Q84,90 74,88 Z" fill="#ffb03c" />
      </>
    ),
  },
};

export const isCharacter = (id: string | null | undefined) => !!id && id in CHARACTERS;

/** A character avatar (round). */
export function CharacterAvatar({ id, size = 44, ring }: { id: string; size?: number; ring?: string }) {
  const c = CHARACTERS[id];
  if (!c) return null;
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className="shrink-0 rounded-full"
      style={{ boxShadow: ring ? `0 0 0 2px var(--color-bg), 0 0 0 4px ${ring}` : undefined }}
      role="img"
      aria-label={id.replace('char-', '')}
    >
      <defs>
        <clipPath id={`clip-${id}`}>
          <circle cx={50} cy={50} r={50} />
        </clipPath>
      </defs>
      <g clipPath={`url(#clip-${id})`}>
        <rect width={100} height={100} fill={c.bg} />
        {c.draw}
      </g>
    </svg>
  );
}
