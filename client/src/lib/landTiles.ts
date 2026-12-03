import { geoCentroid, geoDistance, geoIdentity, geoStream } from 'd3-geo';
import type { MultiPolygon, Polygon, Position } from 'geojson';

/**
 * The detailed land map cut into lon/lat cells, so a zoomed-in globe only projects the few cells
 * on screen instead of every coastline in the world (Eurasia alone is one huge polygon).
 * Cells overlap a little: land is drawn in one flat colour, so the overlap hides the seams.
 */
export interface LandTile {
  geom: MultiPolygon;
  /** centre and angular radius (radians) of a cap that holds the whole cell */
  c: [number, number];
  r: number;
}

const CELL = 10;
const OVERLAP = 0.15;

/**
 * Clips one polygon to a lon/lat rectangle with d3's own rectangle clip, which rejoins the pieces
 * along the edge properly (a naive clip leaves zero-width bridges that show as hairlines).
 * y is flipped to -lat so the plane has the same orientation as a screen, which d3 expects.
 */
function clipPolygon(poly: Position[][], x0: number, y0: number, x1: number, y1: number): Position[][] {
  const rings: Position[][] = [];
  let cur: Position[] | null = null;
  const sink = {
    point(x: number, y: number) { cur?.push([x, -y]); },
    lineStart() { cur = []; },
    lineEnd() {
      if (cur && cur.length > 2) rings.push([...cur, cur[0]]);
      cur = null;
    },
    polygonStart() {},
    polygonEnd() {},
    sphere() {},
  };
  const clip = geoIdentity().reflectY(true).clipExtent([[x0, -y1], [x1, -y0]]);
  geoStream({ type: 'Polygon', coordinates: poly }, clip.stream(sink as never));
  return rings;
}

/**
 * Builds the tiles one lon column at a time between frames (the whole job is a few hundred ms on a
 * phone, too long to do in one go); resolves when done.
 */
export function buildLandTilesInSteps(land: Polygon | MultiPolygon): Promise<LandTile[]> {
  return new Promise((resolve) => {
    const tiles: LandTile[] = [];
    const prep = prepare(land);
    tiles.push(...prep.whole);
    let lon = -180;
    const step = () => {
      tiles.push(...column(prep, lon));
      lon += CELL;
      if (lon < prep.east) setTimeout(step, 0);
      else resolve(tiles);
    };
    setTimeout(step, 0);
  });
}

export function buildLandTiles(land: Polygon | MultiPolygon): LandTile[] {
  const prep = prepare(land);
  const tiles: LandTile[] = [...prep.whole];
  for (let lon = -180; lon < prep.east; lon += CELL) tiles.push(...column(prep, lon));
  return tiles;
}

type Prepared = { polys: Position[][][]; boxes: number[][]; whole: LandTile[]; east: number };

/** Longitudes made continuous (no 360° jumps); null if a ring doesn't close (it circles a pole). */
function unwrap(poly: Position[][]): Position[][] | null {
  const out: Position[][] = [];
  for (const ring of poly) {
    let off = 0;
    const r = ring.map((p, i) => {
      if (i > 0) {
        const d = p[0] - ring[i - 1][0];
        if (d > 180) off -= 360;
        else if (d < -180) off += 360;
      }
      return [p[0] + off, p[1]];
    });
    if (off !== 0) return null;
    out.push(r);
  }
  // keep the polygon's west edge inside [-180, 180)
  const west = Math.min(...out[0].map((p) => p[0]));
  const shift = west < -180 ? 360 : west >= 180 ? -360 : 0;
  return shift ? out.map((r) => r.map((p) => [p[0] + shift, p[1]])) : out;
}

/** Crosses the antimeridian (a jump of more than 180° between neighbours): can't be cut in lon/lat. */
const crosses = (poly: Position[][]) => poly.some((ring) => ring.some((p, i) => i > 0 && Math.abs(p[0] - ring[i - 1][0]) > 180));

function prepare(land: Polygon | MultiPolygon): Prepared {
  const all = land.type === 'Polygon' ? [land.coordinates] : land.coordinates;
  // a polygon across the antimeridian is unwrapped (longitudes past 180°) so it can still be cut;
  // one that circles a pole can't be, and stays whole with its own cap
  const polys: Position[][][] = [];
  const keep: Position[][][] = [];
  for (const p of all) {
    if (!crosses(p)) polys.push(p);
    else {
      const u = unwrap(p);
      if (u) polys.push(u);
      else keep.push(p);
    }
  }
  const whole = keep.map((poly): LandTile => {
    const c = geoCentroid({ type: 'Polygon', coordinates: poly }) as [number, number];
    let r = 0;
    for (const q of poly[0]) r = Math.max(r, geoDistance(c, q as [number, number]));
    return { geom: { type: 'MultiPolygon', coordinates: [poly] }, c, r };
  });
  const boxes = polys.map((poly) => {
    let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
    for (const [x, y] of poly[0]) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    return [x0, y0, x1, y1];
  });
  const east = Math.max(180, ...boxes.map((b) => b[2]));
  return { polys, boxes, whole, east };
}

function column({ polys, boxes }: Prepared, lon: number): LandTile[] {
  const tiles: LandTile[] = [];
  {
    for (let lat = -90; lat < 90; lat += CELL) {
      const x0 = lon - OVERLAP, x1 = lon + CELL + OVERLAP, y0 = lat - OVERLAP, y1 = lat + CELL + OVERLAP;
      const parts: Position[][][] = [];
      polys.forEach((poly, i) => {
        const b = boxes[i];
        if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) return;
        const rings = clipPolygon(poly, x0, y0, x1, y1);
        if (rings.length) parts.push(rings);
      });
      if (!parts.length) continue;
      const c: [number, number] = [lon + CELL / 2, Math.max(-89.9, Math.min(89.9, lat + CELL / 2))];
      const r = Math.max(...[[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map((q) => geoDistance(c, q as [number, number])));
      tiles.push({ geom: { type: 'MultiPolygon', coordinates: parts }, c, r });
    }
  }
  return tiles;
}

/** The tiles that can be on screen: the view is a cap of radius `a` (radians) around `center`. */
export function visibleTiles(tiles: LandTile[], center: [number, number], a: number): MultiPolygon {
  const coords: Position[][][] = [];
  for (const t of tiles) if (geoDistance(center, t.c) < a + t.r + 0.01) coords.push(...t.geom.coordinates);
  return { type: 'MultiPolygon', coordinates: coords };
}
