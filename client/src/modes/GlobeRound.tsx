import { useEffect, useRef, useState } from 'react';
import { Minus, Plus, MapPin } from 'lucide-react';
import { buildLandTilesInSteps, visibleTiles, type LandTile } from '../lib/landTiles';
import { geoCircle, geoDistance, geoGraticule10, geoOrthographic, geoPath, geoInterpolate, type GeoProjection } from 'd3-geo';
import { useHint } from '../state/duel';
import { feature } from 'topojson-client';
import type { MultiPolygon, Polygon } from 'geojson';
import type { Topology } from 'topojson-specification';
import type { ModeProps } from './types';
import { ItemHeader, WaitingNote, currentFeedback } from './ItemHeader';
import { SecondsLeft, TimerBar } from '../components/ui';
import { play } from '../lib/sound';

interface GlobeData {
  name: string;
  index: number;
  total: number;
  seconds: number;
}

const GRACE_MS = 700;
const MIN_ZOOM = 1;
const MAX_ZOOM = 24; // small islands need a close look
const DRAG_PX = 6;
const PAD = 0.045; // room for the atmosphere, as a share of the canvas

/**
 * Land only (no borders), loaded once and cached. 1:50m detail: the server scores pins against
 * 1:50m countries, and 1:110m has no small islands at all.
 */
let landCache: Polygon | MultiPolygon | null = null;
let landPromise: Promise<Polygon | MultiPolygon> | null = null;
function loadLand() {
  landPromise ??= import('world-atlas/land-50m.json').then((m) => {
    const topo = (m.default ?? m) as unknown as Topology;
    const f = feature(topo, topo.objects.land) as unknown as { features: { geometry: Polygon | MultiPolygon }[] } | { geometry: Polygon | MultiPolygon };
    landCache = 'features' in f ? { type: 'MultiPolygon', coordinates: f.features.flatMap((x) => (x.geometry.type === 'Polygon' ? [x.geometry.coordinates] : x.geometry.coordinates)) } : f.geometry;
    void buildLandTilesInSteps(landCache).then((t) => (tilesCache = t));
    return landCache;
  });
  return landPromise;
}

/** The 1:50m land cut into cells, so a zoomed-in globe only projects what is on screen. */
let tilesCache: LandTile[] | null = null;

/** 1:110m land, a few hundred KB lighter: drawn while the globe is moving, the 1:50m one when it rests. */
let coarseCache: Polygon | MultiPolygon | null = null;
void import('world-atlas/land-110m.json').then((m) => {
  const topo = (m.default ?? m) as unknown as Topology;
  const f = feature(topo, topo.objects.land) as unknown as { features: { geometry: Polygon | MultiPolygon }[] } | { geometry: Polygon | MultiPolygon };
  coarseCache = 'features' in f ? { type: 'MultiPolygon', coordinates: f.features.flatMap((x) => (x.geometry.type === 'Polygon' ? [x.geometry.coordinates] : x.geometry.coordinates)) } : f.geometry;
});

const GRATICULE = geoGraticule10();
const SPHERE = { type: 'Sphere' } as const;

interface View {
  rot: [number, number];
  zoom: number;
  zoomTo: number;
  vel: [number, number]; // spin inertia, degrees per ms
  swing: { from: [number, number]; to: [number, number]; t0: number } | null;
}

/**
 * The globe is drawn on a canvas in a requestAnimationFrame loop that reads the view from refs:
 * dragging never re-renders React, so even the detailed map spins at full frame rate.
 */
export function GlobeRound({ item, feedback, onAnswer, waiting }: ModeProps<GlobeData>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // The globe takes exactly the room that is left (width and height), so the round never scrolls.
  const boxRef = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState(0);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const fit = () => setSide(Math.max(200, Math.floor(Math.min(box.clientWidth, box.clientHeight, 680))));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  });
  const [land, setLand] = useState(landCache);
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [sent, setSent] = useState(false);
  const pinRef = useRef(pin);
  pinRef.current = pin;
  const sentRef = useRef(false);
  const view = useRef<View>({ rot: [-15, -30], zoom: 1, zoomTo: 1, vel: [0, 0], swing: null });
  const dirty = useRef(true);
  const proj = useRef<GeoProjection | null>(null);
  const size = useRef({ css: 0, r: 0 });
  const drag = useRef<{ id: number; x: number; y: number; rot: [number, number]; moved: boolean; lx: number; ly: number; lt: number } | null>(null);
  const pointers = useRef(new Map<number, [number, number]>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);

  useEffect(() => {
    if (!land) void loadLand().then(setLand);
  }, [land]);

  useEffect(() => {
    setPin(null);
    setSent(false);
    sentRef.current = false;
    if (!item?.endsAt) return;
    const t = setTimeout(() => submit(), Math.max(0, item.endsAt - GRACE_MS - performance.now()));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.round, item?.item]);

  function submit() {
    if (sentRef.current) return;
    sentRef.current = true;
    setSent(true);
    const p = pinRef.current;
    onAnswer(p ? { lon: p[0], lat: p[1] } : null);
  }

  const fb = item ? currentFeedback(item, feedback) : null;
  const center = fb && Array.isArray(fb.center) ? (fb.center as [number, number]) : null;
  const km = typeof fb?.km === 'number' ? (fb.km as number) : null;
  const inside = fb?.inside === true;
  const nearest = Array.isArray(fb?.nearest) ? (fb!.nearest as [number, number]) : null;
  const outline = Array.isArray(fb?.outline) ? (fb!.outline as [number, number][][]) : [];

  // everything the draw loop needs, kept fresh without restarting it
  const hint = useHint(item);
  const hintCircle = hint && Array.isArray(hint.circle) ? geoCircle().center(hint.circle as [number, number]).radius((hint.km as number) / 111.2)() : null;
  const scene = useRef({ land, pin, outline, nearest, inside, fb: !!fb, hintCircle });
  scene.current = { land, pin, outline, nearest, inside, fb: !!fb, hintCircle };
  useEffect(() => { dirty.current = true; }, [land, pin, fb?.seq, hint]);
  // turn the globe to the hint
  useEffect(() => {
    if (!hint || !Array.isArray(hint.circle)) return;
    const v = view.current;
    v.vel = [0, 0];
    v.swing = { from: [...v.rot] as [number, number], to: [-(hint.circle as number[])[0], -(hint.circle as number[])[1]], t0: performance.now() };
  }, [hint]);

  // After the answer, swing the globe to the country.
  useEffect(() => {
    if (!center) return;
    const v = view.current;
    v.vel = [0, 0];
    v.swing = { from: [...v.rot] as [number, number], to: [-center[0], -center[1]], t0: performance.now() };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fb?.seq]);

  // the draw loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const resize = () => {
      const css = canvas.clientWidth;
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(css * dpr);
      canvas.height = Math.round(css * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      size.current = { css, r: css / 2 - css * PAD };
      dirty.current = true;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let raf = 0, last = performance.now(), wasMoving = false;
    const loop = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      const v = view.current;
      // swing to the answer
      if (v.swing) {
        const t = Math.min(1, (now - v.swing.t0) / 900);
        const e = 1 - (1 - t) ** 3;
        const dl = ((v.swing.to[0] - v.swing.from[0] + 540) % 360) - 180;
        v.rot = [v.swing.from[0] + dl * e, v.swing.from[1] + (v.swing.to[1] - v.swing.from[1]) * e];
        if (t >= 1) v.swing = null;
        dirty.current = true;
      }
      // inertia after a flick
      if (!drag.current && (Math.abs(v.vel[0]) > 0.0005 || Math.abs(v.vel[1]) > 0.0005)) {
        v.rot = [v.rot[0] + v.vel[0] * dt, Math.max(-89, Math.min(89, v.rot[1] + v.vel[1] * dt))];
        const k = Math.pow(0.94, dt / 16);
        v.vel = [v.vel[0] * k, v.vel[1] * k];
        dirty.current = true;
      }
      // smooth zoom
      if (Math.abs(v.zoomTo - v.zoom) > 0.001) {
        v.zoom += (v.zoomTo - v.zoom) * (1 - Math.pow(0.78, dt / 16));
        dirty.current = true;
      }
      const moving = !!drag.current || !!pinch.current || !!v.swing || Math.abs(v.vel[0]) > 0.0005 || Math.abs(v.vel[1]) > 0.0005 || Math.abs(v.zoomTo - v.zoom) > 0.001;
      if (dirty.current || (wasMoving && !moving)) {
        dirty.current = false;
        draw(ctx, moving);
      }
      wasMoving = moving;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, !!item]);

  function draw(ctx: CanvasRenderingContext2D, moving = false) {
    const { css, r } = size.current;
    if (!css) return;
    const v = view.current;
    const s = scene.current;
    const R = r * v.zoom;
    const c = css / 2;
    const p = geoOrthographic().scale(R).translate([c, c]).rotate([v.rot[0], v.rot[1]]).clipAngle(90).precision(moving ? 1.2 : 0.5)
      // cut paths at the canvas edge: zoomed in, the land would otherwise be filled thousands of px off screen
      .clipExtent([[-8, -8], [css + 8, css + 8]]);
    proj.current = p;
    const path = geoPath(p, ctx);
    ctx.clearRect(0, 0, css, css);

    // atmosphere
    const air = ctx.createRadialGradient(c, c, Math.min(R, css), c, c, Math.min(R, css) + css * PAD * 1.2);
    air.addColorStop(0, 'rgba(0,185,190,0.45)');
    air.addColorStop(1, 'rgba(0,185,190,0)');
    ctx.fillStyle = air;
    ctx.beginPath();
    ctx.arc(c, c, Math.min(R, css) + css * PAD * 1.2, 0, Math.PI * 2);
    ctx.fill();

    // ocean
    ctx.save();
    ctx.beginPath();
    path(SPHERE);
    const sea = ctx.createRadialGradient(c - R * 0.3, c - R * 0.35, R * 0.05, c, c, R);
    sea.addColorStop(0, '#4fe0e0');
    sea.addColorStop(0.55, '#139fae');
    sea.addColorStop(1, '#0b4f62');
    ctx.fillStyle = sea;
    ctx.fill();
    ctx.clip();

    ctx.beginPath();
    path(GRATICULE);
    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // zoomed out and moving: the light map is plenty; zoomed in, small islands need the detailed one
    // zoomed in and moving: only the cells of the detailed map that can be on screen
    const landNow = moving && v.zoom < 3 && coarseCache ? coarseCache : s.land;
    const tiled = moving && v.zoom >= 3 && tilesCache && landNow === s.land;
    if (landNow) {
      ctx.beginPath();
      path(tiled ? visibleTiles(tilesCache!, [-v.rot[0], -v.rot[1]], Math.asin(Math.min(1, (css * 0.75) / R))) : landNow);
      ctx.lineJoin = 'round';
      ctx.fillStyle = '#fff1d4';
      ctx.fill();
      if (!moving || landNow !== s.land) {
        ctx.strokeStyle = landNow === s.land ? '#fff1d4' : 'rgba(11,75,88,0.35)';
        ctx.lineWidth = landNow === s.land ? 1.1 : 0.8; // keeps tiny islands visible
        ctx.stroke();
      }
    }

    // the hint: somewhere inside this circle
    if (s.hintCircle && !s.fb) {
      ctx.beginPath();
      path(s.hintCircle);
      ctx.fillStyle = 'rgba(246,183,60,0.18)';
      ctx.fill();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = '#f6b73c';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // the answer
    for (const ring of s.outline) {
      ctx.beginPath();
      path({ type: 'LineString', coordinates: ring });
      ctx.strokeStyle = 'rgba(255,105,115,0.45)';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = '#ff6973';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    const centerLL: [number, number] = [-v.rot[0], -v.rot[1]];
    const seen = (q: [number, number]) => geoDistance(q, centerLL) < Math.PI / 2 - 0.01;
    if (s.fb && s.pin && s.nearest && !s.inside) {
      const ip = geoInterpolate(s.pin, s.nearest);
      ctx.beginPath();
      path({ type: 'LineString', coordinates: Array.from({ length: 33 }, (_, i) => ip(i / 32)) });
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#ff6973';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.setLineDash([]);
      if (seen(s.nearest)) {
        const q = p(s.nearest);
        if (q) {
          ctx.beginPath();
          ctx.arc(q[0], q[1], 4.5, 0, Math.PI * 2);
          ctx.fillStyle = '#ff6973';
          ctx.fill();
          ctx.strokeStyle = '#fff8e6';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }

    // light: a glossy highlight and a soft night side
    const shade = ctx.createRadialGradient(c - R * 0.35, c - R * 0.45, 0, c, c, R * 1.05);
    shade.addColorStop(0, 'rgba(255,255,255,0.34)');
    shade.addColorStop(0.4, 'rgba(255,255,255,0)');
    shade.addColorStop(1, 'rgba(8,40,52,0.38)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, css, css);
    ctx.restore();

    // the pin
    if (s.pin && seen(s.pin)) {
      const q = p(s.pin);
      if (q) {
        ctx.save();
        ctx.translate(q[0], q[1]);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.ellipse(0, 2, 5, 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-9, -14, -11, -20, -11, -25);
        ctx.arc(0, -25, 11, Math.PI, 0);
        ctx.bezierCurveTo(11, -20, 9, -14, 0, 0);
        ctx.fillStyle = s.fb && s.inside ? '#15788c' : '#ff6973';
        ctx.fill();
        ctx.strokeStyle = '#fff8e6';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -25, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#fff8e6';
        ctx.fill();
        ctx.restore();
      }
    }
  }

  const setZoom = (z: number) => {
    view.current.zoomTo = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
  };

  if (waiting) return <WaitingNote />;
  if (!item) return <div className="m-auto text-muted">…</div>;
  const locked = sent || !!fb;
  const shownEnd = item.endsAt ? item.endsAt - GRACE_MS : null;
  const result = fb ? (km === null ? 'No pin' : inside ? 'Inside!' : `${km.toLocaleString('en')} km away`) : undefined;

  const local = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = canvasRef.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ItemHeader item={item} fb={fb} hideTimer result={result} />
      {!fb && shownEnd && (
        <div className="-mt-1.5">
          <div className="mb-1 flex justify-end"><SecondsLeft endsAt={shownEnd} className="text-sm font-bold" tick /></div>
          <TimerBar endsAt={shownEnd} totalMs={item.data.seconds * 1000} />
        </div>
      )}

      <div className="mt-2 shrink-0 text-center">
        <div className="label">Pin the country</div>
        <h2 className="font-display text-3xl font-bold tracking-tight">{item.data.name}</h2>
        <p className="mt-0.5 text-xs text-muted">
          {fb ? (inside ? `+${fb.points}: right inside` : km !== null ? `+${fb.points}` : 'Time’s up') : 'Drag to spin, pinch or +/− to zoom, tap to drop your pin'}
        </p>
      </div>

      <div ref={boxRef} className="relative mt-2 flex min-h-[200px] flex-1 items-center justify-center">
        <div className="relative" style={{ width: side || undefined, height: side || undefined }}>
        <canvas
          ref={canvasRef}
          className="block h-full w-full cursor-grab touch-none select-none active:cursor-grabbing"
          data-no-tap-sound
          onPointerDown={(e) => {
            (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
            pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
            view.current.vel = [0, 0];
            view.current.swing = null;
            if (pointers.current.size === 2) {
              const [a, b] = [...pointers.current.values()];
              pinch.current = { dist: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: view.current.zoomTo };
              drag.current = null; // a pinch is never a tap or a spin
              return;
            }
            if (drag.current) return;
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, rot: [...view.current.rot] as [number, number], moved: false, lx: e.clientX, ly: e.clientY, lt: performance.now() };
          }}
          onPointerMove={(e) => {
            if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
            if (pinch.current && pointers.current.size >= 2) {
              const [a, b] = [...pointers.current.values()];
              const k = Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(1, pinch.current.dist);
              const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, pinch.current.zoom * k));
              view.current.zoom = view.current.zoomTo = z;
              dirty.current = true;
              return;
            }
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            const dx = e.clientX - d.x;
            const dy = e.clientY - d.y;
            if (!d.moved && Math.hypot(dx, dy) < DRAG_PX) return;
            d.moved = true;
            // degrees per pixel: one globe width ≈ 180°, slower when zoomed in
            const k = 180 / (Math.PI * size.current.r * view.current.zoom) * 1.0;
            const v = view.current;
            const now = performance.now();
            const ddt = Math.max(1, now - d.lt);
            v.vel = [((e.clientX - d.lx) * k) / ddt, (-(e.clientY - d.ly) * k) / ddt];
            d.lx = e.clientX; d.ly = e.clientY; d.lt = now;
            v.rot = [d.rot[0] + dx * k, Math.max(-89, Math.min(89, d.rot[1] - dy * k))];
            dirty.current = true;
          }}
          onPointerUp={(e) => {
            pointers.current.delete(e.pointerId);
            if (pinch.current) {
              if (pointers.current.size < 2) pinch.current = null;
              return;
            }
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            drag.current = null;
            // no inertia if the finger stopped before lifting
            if (performance.now() - d.lt > 80) view.current.vel = [0, 0];
            if (d.moved || locked) return;
            view.current.vel = [0, 0];
            const [x, y] = local(e);
            const c = size.current.css / 2;
            if (Math.hypot(x - c, y - c) > size.current.r * view.current.zoom) return; // off the globe
            const ll = proj.current?.invert?.([x, y]);
            if (!ll || !Number.isFinite(ll[0]) || !Number.isFinite(ll[1])) return;
            setPin([ll[0], ll[1]]);
            play('pickUp');
          }}
          onPointerCancel={(e) => {
            pointers.current.delete(e.pointerId);
            pinch.current = null;
            drag.current = null;
          }}
          onWheel={(e) => setZoom(view.current.zoomTo * (e.deltaY < 0 ? 1.2 : 1 / 1.2))}
        />
        <div className="absolute bottom-1 right-1 flex flex-col gap-1.5">
          <button type="button" className="btn btn-secondary h-11 w-11 rounded-full p-0 shadow-md" onClick={() => setZoom(view.current.zoomTo * 1.7)} aria-label="Zoom in"><Plus size={18} /></button>
          <button type="button" className="btn btn-secondary h-11 w-11 rounded-full p-0 shadow-md" onClick={() => setZoom(view.current.zoomTo / 1.7)} aria-label="Zoom out"><Minus size={18} /></button>
        </div>
        </div>
      </div>

      <button onClick={submit} disabled={locked || !pin} className="btn btn-primary mt-3 w-full shrink-0 py-3.5">
        {fb ? `+${fb.points}` : sent ? 'Checking…' : pin ? (<><MapPin size={18} /> Lock in</>) : 'Tap the globe to drop a pin'}
      </button>
    </div>
  );
}
