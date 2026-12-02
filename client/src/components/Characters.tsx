import type { ReactNode } from 'react';

/**
 * The 20 Premium characters (ids `char-*` in server/src/icons.ts). Flat SVG faces on a round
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

  // ---- people (each: shoulders, neck, head; skin tones vary)
  'char-genius': {
    bg: '#00b9be',
    draw: (
      <>
        <path d="M12,100 Q16,80 50,80 Q84,80 88,100 Z" fill="#8a5a3c" />
        <rect x={44} y={70} width={12} height={12} fill="#f2c4a0" />
        {/* wild white hair */}
        <g fill="#f4f1ea">
          <circle cx={24} cy={46} r={11} /><circle cx={76} cy={46} r={11} /><circle cx={30} cy={30} r={12} />
          <circle cx={70} cy={30} r={12} /><circle cx={50} cy={24} r={13} /><circle cx={18} cy={60} r={8} /><circle cx={82} cy={60} r={8} />
        </g>
        <ellipse cx={50} cy={53} rx={22} ry={24} fill="#f2c4a0" />
        <path d="M34,40 Q40,36 46,40 M54,40 Q60,36 66,40" fill="none" stroke="#f4f1ea" strokeWidth={4} strokeLinecap="round" />
        {eyes(48, 9, 3.8)}
        {/* bushy moustache */}
        <path d="M36,64 Q42,57 50,61 Q58,57 64,64 Q57,68 50,65 Q43,68 36,64 Z" fill="#f4f1ea" />
        <path d="M45,71 Q50,73 55,71" fill="none" stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
      </>
    ),
  },
  'char-drunk': {
    bg: '#7b7790',
    draw: (
      <>
        <path d="M12,100 Q16,80 50,80 Q84,80 88,100 Z" fill="#15788c" />
        <rect x={44} y={70} width={12} height={12} fill="#e8b48e" />
        <ellipse cx={50} cy={54} rx={24} ry={25} fill="#e8b48e" />
        {/* beanie */}
        <path d="M25,46 Q26,22 50,22 Q74,22 75,46 Z" fill="#ff6973" />
        <rect x={23} y={41} width={54} height={8} rx={4} fill="#d9535d" />
        <circle cx={50} cy={20} r={5} fill={CREAM} />
        {/* sleepy eyes: half-closed lids */}
        <circle cx={40} cy={57} r={4.4} fill={INK} /><circle cx={60} cy={57} r={4.4} fill={INK} />
        <rect x={34} y={51} width={12} height={5.5} fill="#e8b48e" /><rect x={54} y={51} width={12} height={5.5} fill="#e8b48e" />
        <path d="M35,56.5 H45 M55,56.5 H65" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
        {/* big red nose, rosy cheeks, wonky grin, stubble */}
        <ellipse cx={34} cy={65} rx={6} ry={4} fill="#ff6973" opacity={0.55} />
        <ellipse cx={66} cy={65} rx={6} ry={4} fill="#ff6973" opacity={0.55} />
        <circle cx={50} cy={64} r={6.5} fill="#e2504f" />
        <path d="M41,73 Q49,78 60,71" fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
        <g fill="#8b6a55" opacity={0.6}>
          <circle cx={38} cy={76} r={0.9} /><circle cx={44} cy={79} r={0.9} /><circle cx={56} cy={79} r={0.9} /><circle cx={62} cy={76} r={0.9} /><circle cx={50} cy={81} r={0.9} />
        </g>
        {/* green bottle in hand, a little tilted */}
        <g transform="translate(-9 -7) rotate(14 80 80)">
          <rect x={77} y={52} width={7} height={6} rx={1.5} fill="#c8a24a" />
          <path d="M77.5,58 L83.5,58 L84,64 Q91,68 91,76 L91,100 L70,100 L70,76 Q70,68 77,64 Z" fill="#3f8f4f" />
          <path d="M73,72 Q73,68 77,66 L77,96 L73,96 Z" fill="#7cc48a" opacity={0.55} />
          <rect x={71.5} y={80} width={18} height={11} rx={2} fill={CREAM} />
          <path d="M75,85.5 H86" stroke="#e2504f" strokeWidth={2} strokeLinecap="round" />
        </g>
        <ellipse cx={65} cy={88} rx={9} ry={6} fill="#e8b48e" />
        {/* hiccup bubbles */}
        <circle cx={80} cy={30} r={4} fill="none" stroke={CREAM} strokeWidth={1.8} />
        <circle cx={86} cy={20} r={2.6} fill="none" stroke={CREAM} strokeWidth={1.6} />
      </>
    ),
  },
  'char-witch': {
    bg: '#46425e',
    draw: (
      <>
        <circle cx={80} cy={22} r={7} fill="#f0c45a" />
        <circle cx={83} cy={20} r={6} fill="#46425e" />
        <path d="M12,100 Q16,80 50,80 Q84,80 88,100 Z" fill="#2f2b45" />
        {/* purple hair behind */}
        <path d="M24,50 Q20,78 30,86 L36,60 Z M76,50 Q80,78 70,86 L64,60 Z" fill="#8e5bd0" />
        <rect x={44} y={70} width={12} height={12} fill="#a8d8a0" />
        <ellipse cx={50} cy={56} rx={22} ry={23} fill="#a8d8a0" />
        <path d="M28,48 Q36,40 50,42 Q64,40 72,48 L72,44 Q50,30 28,44 Z" fill="#8e5bd0" />
        {/* pointy hat */}
        <path d="M14,44 Q50,36 86,44 Q50,50 14,44 Z" fill={INK} />
        <path d="M30,42 L52,4 Q56,2 56,8 L70,42 Z" fill={INK} />
        <rect x={31} y={34} width={38} height={6} fill="#8e5bd0" />
        <rect x={46} y={33} width={8} height={8} rx={1.5} fill="#f0c45a" />
        {eyes(56, 9, 4)}
        <path d="M50,58 L56,68 L49,68" fill="none" stroke="#7fb877" strokeWidth={2.4} strokeLinejoin="round" />
        <path d="M42,73 Q50,78 58,73" fill="none" stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
        <circle cx={62} cy={66} r={1.6} fill="#5b8f55" />
      </>
    ),
  },
  'char-boss': {
    bg: '#ff6973',
    draw: (
      <>
        {/* blazer with lapels and a pearl necklace */}
        <path d="M12,100 Q16,80 50,80 Q84,80 88,100 Z" fill={INK} />
        <path d="M40,80 L50,98 L60,80 Z" fill={CREAM} />
        <path d="M36,80 L46,100 L40,100 L30,82 Z M64,80 L54,100 L60,100 L70,82 Z" fill="#46425e" />
        <rect x={44} y={70} width={12} height={12} fill="#c68642" />
        <path d="M42,82 Q50,90 58,82" fill="none" stroke="#fff" strokeWidth={2.4} strokeDasharray="0.1 4" strokeLinecap="round" />
        {/* sleek bob */}
        <path d="M24,56 Q22,24 50,24 Q78,24 76,56 L76,72 L64,72 L64,50 L36,50 L36,72 L24,72 Z" fill="#2f2b45" />
        <ellipse cx={50} cy={55} rx={18} ry={21} fill="#c68642" />
        <path d="M32,48 Q42,30 66,40 Q56,34 40,40 Z" fill="#2f2b45" />
        {/* sharp brows, confident look, red lips */}
        <path d="M37,47 L46,45 M54,45 L63,47" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
        <circle cx={42} cy={53} r={3.6} fill={INK} /><circle cx={58} cy={53} r={3.6} fill={INK} />
        <path d="M43,67 Q50,64 57,67 Q50,72 43,67 Z" fill="#d61f3a" />
        <circle cx={33} cy={63} r={2.2} fill="#f0c45a" /><circle cx={67} cy={63} r={2.2} fill="#f0c45a" />
      </>
    ),
  },
  'char-scientist': {
    bg: '#15788c',
    draw: (
      <>
        {/* lab coat */}
        <path d="M12,100 Q16,80 50,80 Q84,80 88,100 Z" fill="#f4f6f8" />
        <path d="M42,80 L50,94 L58,80 Z" fill="#00b9be" />
        <path d="M40,80 L48,100 M60,80 L52,100" stroke="#c9d1d9" strokeWidth={2} />
        <rect x={64} y={88} width={10} height={3} rx={1.5} fill="#ff6973" />
        <rect x={44} y={70} width={12} height={12} fill="#f2c4a0" />
        <ellipse cx={50} cy={54} rx={22} ry={24} fill="#f2c4a0" />
        {/* short hair */}
        <path d="M28,48 Q26,26 50,26 Q74,26 72,48 Q66,36 50,36 Q34,36 28,48 Z" fill="#8a5a3c" />
        {/* safety goggles on the eyes */}
        <rect x={26} y={44} width={48} height={4} rx={2} fill="#2f2b45" />
        <rect x={31} y={42} width={17} height={14} rx={6} fill="#bfe9ec" stroke="#2f2b45" strokeWidth={2.4} />
        <rect x={52} y={42} width={17} height={14} rx={6} fill="#bfe9ec" stroke="#2f2b45" strokeWidth={2.4} />
        <circle cx={39.5} cy={49} r={3.4} fill={INK} /><circle cx={60.5} cy={49} r={3.4} fill={INK} />
        {smile(66, 7)}
        {/* bubbling flask */}
        <path d="M80,56 L80,66 L72,82 Q71,86 75,86 L91,86 Q95,86 94,82 L86,66 L86,56 Z" fill="#f4f6f8" opacity={0.95} />
        <path d="M75,76 L91,76 L94,82 Q95,86 91,86 L75,86 Q71,86 72,82 Z" fill="#7ee081" />
        <circle cx={82} cy={50} r={2.4} fill="#7ee081" /><circle cx={86} cy={44} r={1.6} fill="#7ee081" />
      </>
    ),
  },
  'char-fighter': {
    bg: '#f0c45a',
    draw: (
      <>
        <path d="M12,100 Q16,80 50,80 Q84,80 88,100 Z" fill="#8d5a3b" />
        <rect x={44} y={70} width={12} height={12} fill="#8d5a3b" />
        <ellipse cx={50} cy={54} rx={23} ry={24} fill="#8d5a3b" />
        <path d="M27,46 Q27,28 50,28 Q73,28 73,46 Q62,38 50,38 Q38,38 27,46 Z" fill="#2f2b45" />
        {/* red headband with tails */}
        <rect x={26} y={38} width={48} height={7} rx={3} fill="#e2504f" />
        <path d="M74,40 Q86,36 90,28 M74,43 Q88,46 92,40" fill="none" stroke="#e2504f" strokeWidth={4} strokeLinecap="round" />
        {/* fierce brows */}
        <path d="M35,49 L46,53 M65,49 L54,53" stroke={INK} strokeWidth={3.4} strokeLinecap="round" />
        <circle cx={41} cy={57} r={3.6} fill={INK} /><circle cx={59} cy={57} r={3.6} fill={INK} />
        <path d="M43,70 H57" stroke={INK} strokeWidth={3} strokeLinecap="round" />
        {/* plaster on the cheek */}
        <rect x={60} y={62} width={11} height={5} rx={1.5} fill={CREAM} transform="rotate(-20 65 64)" />
        {/* boxing gloves up */}
        <ellipse cx={17} cy={84} rx={13} ry={15} fill="#e2504f" />
        <ellipse cx={83} cy={84} rx={13} ry={15} fill="#e2504f" />
        <path d="M10,78 Q17,72 24,78 M76,78 Q83,72 90,78" fill="none" stroke="#b83a39" strokeWidth={2.4} strokeLinecap="round" />
      </>
    ),
  },
  'char-worker': {
    bg: '#00b9be',
    draw: (
      <>
        {/* high-vis vest */}
        <path d="M12,100 Q16,80 50,80 Q84,80 88,100 Z" fill="#ff8a1f" />
        <path d="M20,90 H80 M18,96 H82" stroke="#e8eef0" strokeWidth={3} />
        <path d="M44,80 L50,90 L56,80 Z" fill="#6f8fa8" />
        <rect x={44} y={70} width={12} height={12} fill="#e0a47a" />
        <ellipse cx={50} cy={56} rx={22} ry={23} fill="#e0a47a" />
        {/* hard hat */}
        <path d="M24,44 Q24,20 50,20 Q76,20 76,44 Z" fill="#f0c45a" />
        <rect x={18} y={42} width={64} height={7} rx={3.5} fill="#e2ad3c" />
        <rect x={47} y={20} width={6} height={22} rx={2} fill="#e2ad3c" />
        {eyes(57, 9, 3.8)}
        {/* big moustache */}
        <path d="M36,68 Q43,62 50,66 Q57,62 64,68 Q57,71 50,69 Q43,71 36,68 Z" fill="#6b4a33" />
        <path d="M45,74 Q50,76 55,74" fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
        {/* pencil behind the ear */}
        <rect x={70} y={50} width={4} height={14} rx={1} fill="#ff6973" transform="rotate(20 72 57)" />
      </>
    ),
  },
  'char-gymbro': {
    bg: '#ff6973',
    draw: (
      <>
        {/* huge shoulders in a tank top */}
        <path d="M2,100 Q4,72 30,74 Q50,82 70,74 Q96,72 98,100 Z" fill="#c68642" />
        <path d="M30,100 L34,80 Q50,88 66,80 L70,100 Z" fill="#2f2b45" />
        <path d="M14,86 Q22,80 28,88 M86,86 Q78,80 72,88" fill="none" stroke="#a86b32" strokeWidth={2.4} strokeLinecap="round" />
        <rect x={42} y={66} width={16} height={14} fill="#c68642" />
        <ellipse cx={50} cy={50} rx={21} ry={22} fill="#c68642" />
        {/* buzz cut + sweatband */}
        <path d="M30,42 Q30,26 50,26 Q70,26 70,42 Q60,34 50,34 Q40,34 30,42 Z" fill="#2f2b45" />
        <rect x={29} y={36} width={42} height={7} rx={3.5} fill="#00b9be" />
        {/* confident wink and grin */}
        <circle cx={41} cy={51} r={3.6} fill={INK} />
        <path d="M54,51 Q59,48 64,51" fill="none" stroke={INK} strokeWidth={2.8} strokeLinecap="round" />
        <path d="M40,60 Q50,70 60,60 Z" fill="#fff" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
        {/* little sweat drop */}
        <path d="M74,30 Q78,36 74,39 Q70,36 74,30 Z" fill="#bfe9ec" />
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
