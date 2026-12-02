import { MATCH_DOMAINS } from '../lib/domains';

/**
 * Home backdrop: two very soft colour glows and the games' outline icons, faint, around the edges.
 * Pure CSS, fixed (it never moves with scroll), and the middle stays empty.
 */
const SPOTS: [string, string, number, number][] = [
  // left, top, size, tilt
  ['4%', '8%', 46, -12], ['14%', '30%', 30, 8], ['6%', '54%', 38, -6], ['16%', '76%', 28, 14], ['5%', '90%', 34, -10],
  ['92%', '6%', 40, 10], ['82%', '24%', 28, -8], ['93%', '44%', 36, 6], ['84%', '64%', 30, -14], ['92%', '84%', 44, 8],
  ['28%', '4%', 26, 6], ['70%', '3%', 30, -6], ['30%', '94%', 28, -8], ['68%', '93%', 32, 10], ['50%', '97%', 24, 0],
];

export function HomeBackdrop() {
  return (
    <div aria-hidden className="default-deco pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-red/15 blur-3xl" />
      <div className="absolute -bottom-48 -right-40 h-[36rem] w-[36rem] rounded-full bg-cyan/15 blur-3xl" />
      {MATCH_DOMAINS.map((d, i) => {
        const [left, top, size, tilt] = SPOTS[i % SPOTS.length];
        return (
          <d.icon
            key={d.id}
            size={size}
            strokeWidth={1.6}
            className="absolute text-slate/[0.07] motion-safe:animate-[drift_12s_ease-in-out_infinite]"
            style={{ left, top, rotate: `${tilt}deg`, animationDelay: `${-i * 1.3}s` }}
          />
        );
      })}
    </div>
  );
}
