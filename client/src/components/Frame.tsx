import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Crown } from 'lucide-react';
import { cn } from '../lib/cn';

/**
 * Avatar borders (ids in server/src/premium.ts → FRAMES). The frame is drawn around whatever avatar
 * is inside (letter, icon or character), with a few px of padding.
 */
/** Padding a border adds on each side of an avatar of this size. */
export const framePad = (size: number) => Math.max(3, Math.round(size * 0.09));
/** Outer size of an avatar with this border (borders add padding all round). */
export const framedSize = (size: number, frame?: string | null) => (frame && frame !== 'none' ? size + framePad(size) * 2 : size);

export function AvatarFrame({ frame, size, color, children }: { frame?: string | null; size: number; color?: string; children: ReactNode }) {
  const still = useReducedMotion();
  if (!frame || frame === 'none') return <>{children}</>;
  const pad = framePad(size);
  const outer = size + pad * 2;
  const spin = (sec: number) => (still ? undefined : { animate: { rotate: 360 }, transition: { duration: sec, repeat: Infinity, ease: 'linear' as const } });
  const ring = (bg: string, extra?: object) => (
    <motion.span aria-hidden className="absolute inset-0 rounded-full" style={{ background: bg, ...extra }} />
  );

  let deco: ReactNode = null;
  switch (frame) {
    case 'prism': {
      // a holographic ring: a blurred halo and the ring itself turn and shift hue, a white glint runs the other way
      const holo = 'conic-gradient(#ff4d8d, #ffb03c, #ffe76b, #3ee6a8, #2bb6ff, #9b6bff, #ff4d8d)';
      deco = (
        <>
          <span aria-hidden className="frame-hue absolute inset-0">
            <motion.span className="absolute inset-0 rounded-full" style={{ background: holo, filter: `blur(${Math.max(4, pad * 1.4)}px)`, opacity: 0.85 }} {...spin(2.6)} />
            <motion.span className="absolute inset-0 rounded-full" style={{ background: holo }} {...spin(2.6)} />
          </span>
          <motion.span
            aria-hidden
            className="absolute inset-0 rounded-full"
            style={{ background: 'conic-gradient(transparent 0 62%, #fff0 66%, #ffffffee 74%, #fff0 82%, transparent 0)' }}
            {...(still ? {} : { animate: { rotate: -360 }, transition: { duration: 1.3, repeat: Infinity, ease: 'linear' as const } })}
          />
        </>
      );
      break;
    }
    case 'comet': {
      // two gold comets chase each other round a dark ring; their tails fade behind them and the ring breathes light
      const tail = (c1: string, c2: string) => `conic-gradient(transparent 0deg 190deg, ${c1}66 280deg, ${c1} 330deg, ${c2} 356deg, transparent 360deg)`;
      const head = (s: number) => (
        <span aria-hidden className="absolute left-1/2 top-0 rounded-full bg-white" style={{ width: s, height: s, translate: `-50% ${pad / 2 - s / 2}px`, boxShadow: `0 0 ${s}px #fff3b0, 0 0 ${s * 2.4}px #ffb03c, 0 0 ${s * 4}px #ff8a1f` }} />
      );
      const dot = Math.max(4, pad * 1.25);
      deco = (
        <>
          <motion.span
            aria-hidden
            className="absolute inset-0 rounded-full"
            style={{ background: 'radial-gradient(circle, #2a1e12 58%, #4a3214 100%)' }}
            animate={still ? undefined : { boxShadow: ['0 0 4px #c9922e66', `0 0 ${pad * 3}px #ffcf5a`, '0 0 4px #c9922e66'] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.span aria-hidden className="absolute inset-0 rounded-full" {...spin(1.6)}>
            <span className="absolute inset-0 rounded-full" style={{ background: tail('#c9922e', '#fff3b0') }} />
            {head(dot)}
          </motion.span>
          <motion.span aria-hidden className="absolute inset-0 rounded-full" style={{ rotate: 180 }} {...(still ? {} : { animate: { rotate: 540 }, transition: { duration: 1.6, repeat: Infinity, ease: 'linear' as const } })}>
            <span className="absolute inset-0 rounded-full" style={{ background: tail('#b8742a', '#ffd86b'), opacity: 0.8 }} />
            {head(dot * 0.75)}
          </motion.span>
        </>
      );
      break;
    }
    case 'gold':
      deco = <motion.span aria-hidden className="absolute inset-0 rounded-full" style={{ background: 'conic-gradient(#f6d365, #c9922e, #fff3b0, #c9922e, #f6d365)' }} {...spin(6)} />;
      break;
    case 'sunset':
      deco = <motion.span aria-hidden className="absolute inset-0 rounded-full" style={{ background: 'conic-gradient(#ff6973, #ffb0a3, #ffeecc, #ffb0a3, #ff6973)' }} {...spin(5)} />;
      break;
    case 'ocean':
      deco = <motion.span aria-hidden className="absolute inset-0 rounded-full" style={{ background: 'conic-gradient(#15788c, #00b9be, #d2f0ef, #00b9be, #15788c)' }} {...spin(3)} />;
      break;
    case 'neon':
      deco = (
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full"
          style={{ background: '#00b9be' }}
          animate={still ? undefined : { boxShadow: ['0 0 0px #00b9be', '0 0 14px #00b9be', '0 0 0px #00b9be'] }}
          transition={{ duration: 1.6, repeat: Infinity }}
        />
      );
      break;
    case 'dashes':
      deco = <motion.span aria-hidden className="absolute inset-0 rounded-full border-[3px] border-dashed" style={{ borderColor: '#ff6973' }} {...spin(8)} />;
      break;
    case 'sparkle':
      deco = (
        <>
          {ring('conic-gradient(#ffb0a3, #00b9be, #ff6973, #ffb0a3)')}
          {!still && [0, 1, 2, 3].map((i) => (
            <motion.span
              key={i}
              aria-hidden
              className="absolute h-1.5 w-1.5 rounded-full bg-white"
              style={{ left: `${[50, 95, 50, 5][i]}%`, top: `${[2, 50, 96, 50][i]}%`, translate: '-50% -50%' }}
              animate={{ opacity: [0, 1, 0], scale: [0.4, 1.3, 0.4] }}
              transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.35 }}
            />
          ))}
        </>
      );
      break;
    case 'flame':
      deco = (
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full"
          style={{ background: 'conic-gradient(from 200deg, #ff6973, #ffb03c, #ffd86b, #ffb03c, #ff6973)' }}
          animate={still ? undefined : { scale: [1, 1.06, 1], rotate: [0, 8, -8, 0] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        />
      );
      break;
    default:
      return <>{children}</>;
  }
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: outer, height: outer }}>
      {deco}
      <span className="relative rounded-full" style={{ boxShadow: '0 0 0 2px var(--color-bg)' }}>{children}</span>
    </span>
  );
}

/** A player's name, coloured with a PRO badge for Premium players. */
/** The default PRO name: a deep ruby red with a light sheen in the middle (lighter on dark panels). */
export const PRO_RED = ['#8e0d24', '#d01f3c', '#8e0d24'];
export const PRO_RED_ON_DARK = ['#ff4d63', '#ff9aa6', '#ff4d63'];

/** CSS for a player's chosen PRO name colours: one solid colour, or a left-to-right gradient. */
export function nameColorStyle(colors: string[]): React.CSSProperties {
  return colors.length === 1
    ? { color: colors[0] }
    : { backgroundImage: `linear-gradient(90deg, ${colors.join(', ')})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' };
}

export function PlayerName({ name, premium, colors, className, badge = true, onDark }: { name: string; premium?: boolean; /** chosen PRO name colours (1–3) */ colors?: string[] | null; className?: string; badge?: boolean; /** on a dark panel: lighter colours */ onDark?: boolean }) {
  if (!premium) return <span className={className}>{name}</span>;
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1', className)}>
      {colors && colors.length > 0 ? (
        <span className="truncate" style={nameColorStyle(colors)}>{name}</span>
      ) : (
        <span className="truncate" style={nameColorStyle(onDark ? PRO_RED_ON_DARK : PRO_RED)}>{name}</span>
      )}
      {badge && (
        <span className={cn('inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-px text-[9px] font-bold tracking-wider', onDark ? 'bg-cream text-slate' : 'bg-slate text-cream')} title="Premium player">
          <Crown size={9} /> PRO
        </span>
      )}
    </span>
  );
}
