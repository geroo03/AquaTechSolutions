/**
 * Plano aproximado del techo para el panel y el PDF:
 * - planShapes: los sectores en metros (x al este, y al norte), con el largo de cada lado. Los dibujados
 *   conservan su posición real; los cargados a mano van como rectángulos al costado.
 * - aerialImage: foto aérea de IDECOR encuadrada en la propiedad, con los sectores marcados (canvas).
 */
import { sectorQuoteM2, type Measure, type Sector } from './calculo';
import { BASE_LAYERS, inGranCordoba, polygonToLatLngs } from './geo';

export interface PlanShape {
  n: number;
  sector: Sector;
  points: [number, number][]; // metros
  sides: number[]; // metros, lado i = points[i] → points[i+1]
  m2: number | null; // m² presupuestados
  drawn: boolean;
}

const R = 6378137;

export function planShapes(measure: Measure): PlanShape[] {
  const withArea = measure.sectors.map((sector, i) => ({ sector, n: i + 1 })).filter(({ sector }) => sector.planArea > 0);
  const rings = withArea.map(({ sector }) => polygonToLatLngs(sector.polygon));
  const all = rings.flat();
  const lat0 = all.length ? all.reduce((a, p) => a + p[0], 0) / all.length : 0;
  const lng0 = all.length ? all.reduce((a, p) => a + p[1], 0) / all.length : 0;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const toMeters = ([lat, lng]: [number, number]): [number, number] =>
    [((lng - lng0) * Math.PI / 180) * R * k, ((lat - lat0) * Math.PI / 180) * R];

  const drawn = withArea.map((w, i) => ({ ...w, points: rings[i].map(toMeters) })).filter(w => w.points.length >= 3);
  const xs = drawn.flatMap(d => d.points.map(p => p[0]));
  const ys = drawn.flatMap(d => d.points.map(p => p[1]));
  // Separación entre los sectores cargados a mano: proporcional al tamaño, para que entren las cotas en el plano.
  const sizes = withArea.map(({ sector }) => Math.max(sector.manual?.length ?? 0, sector.manual?.width ?? 0, Math.sqrt(sector.planArea)));
  if (xs.length) sizes.push(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const GAP = Math.max(3, Math.max(...sizes, 0) * 0.25);
  let x = xs.length ? Math.max(...xs) + GAP : 0;
  const top = ys.length ? Math.max(...ys) : 0;

  const shapes: PlanShape[] = [];
  for (const { sector, n } of withArea) {
    const d = drawn.find(w => w.sector.id === sector.id);
    let points: [number, number][];
    if (d) points = d.points;
    else {
      const l = sector.manual?.length || Math.sqrt(sector.planArea);
      const w = sector.manual?.width || sector.planArea / l;
      points = [[x, top], [x + l, top], [x + l, top - w], [x, top - w]];
      x += l + GAP;
    }
    const sides = points.map((p, i) => {
      const q = points[(i + 1) % points.length];
      return Math.hypot(q[0] - p[0], q[1] - p[1]);
    });
    shapes.push({ n, sector, points, sides, m2: sectorQuoteM2(sector, measure.margin), drawn: Boolean(d) });
  }
  return shapes;
}

/** Caja que contiene todas las formas, en metros. */
export function bounds(shapes: PlanShape[]) {
  const xs = shapes.flatMap(s => s.points.map(p => p[0]));
  const ys = shapes.flatMap(s => s.points.map(p => p[1]));
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

export const centroid = (points: [number, number][]): [number, number] =>
  [points.reduce((a, p) => a + p[0], 0) / points.length, points.reduce((a, p) => a + p[1], 0) / points.length];

export const formatMeters = (m: number) => `${m.toLocaleString('es-AR', { maximumFractionDigits: 1, minimumFractionDigits: m < 10 ? 1 : 0 })} m`;

// ---------- Foto aérea ----------

const TILE = 256;
const project = (lat: number, lng: number, z: number) => {
  const scale = TILE * 2 ** z;
  const phi = (lat * Math.PI) / 180;
  return { x: ((lng + 180) / 360) * scale, y: ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2) * scale };
};
const metersPerPixel = (lat: number, z: number) => (2 * Math.PI * R * Math.cos((lat * Math.PI) / 180)) / (TILE * 2 ** z);

const loadTile = (url: string, ms = 8000) => new Promise<HTMLImageElement | null>(resolve => {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  const t = setTimeout(() => resolve(null), ms);
  img.onload = () => { clearTimeout(t); resolve(img); };
  img.onerror = () => { clearTimeout(t); resolve(null); };
  img.src = url;
});

/**
 * Foto aérea encuadrada en los sectores dibujados: el techo ocupa la mayor parte, con un poco de
 * alrededor (mínimo ~24 m de lado) para reconocer la casa. null si no hay dibujos o no hay foto.
 */
export async function aerialImage(measure: Measure, width = 1400): Promise<{ image: string; width: number; height: number; attribution: string } | null> {
  const drawn = measure.sectors.map((s, i) => ({ s, n: i + 1, ring: polygonToLatLngs(s.polygon) })).filter(d => d.ring.length >= 3);
  if (!drawn.length) return null;
  const pts = drawn.flatMap(d => d.ring);
  const lats = pts.map(p => p[0]);
  const lngs = pts.map(p => p[1]);
  const latC = (Math.min(...lats) + Math.max(...lats)) / 2;
  const lngC = (Math.min(...lngs) + Math.max(...lngs)) / 2;
  if (!inGranCordoba(latC, lngC)) return null; // fuera del Gran Córdoba no hay foto de IDECOR

  // Encuadre en metros: el techo + 35% de cada lado, mínimo 24 m, proporción entre 4:3 y 3:2
  const a0 = project(Math.max(...lats), Math.min(...lngs), 0);
  const b0 = project(Math.min(...lats), Math.max(...lngs), 0);
  const mpp0 = metersPerPixel(latC, 0);
  let wM = Math.max((b0.x - a0.x) * mpp0 * 1.7, 24);
  let hM = Math.max((b0.y - a0.y) * mpp0 * 1.7, 24);
  if (wM / hM < 4 / 3) wM = hM * 4 / 3;
  if (wM / hM > 3 / 2) hM = wM * 2 / 3;
  const height = Math.round(width * hM / wM);
  const z = Math.log2((width * mpp0) / wM); // fraccionario: más allá del 20 se estira la foto
  const c = project(latC, lngC, z);
  const origin = { x: c.x - width / 2, y: c.y - height / 2 };
  const toCanvas = ([lat, lng]: [number, number]) => { const p = project(lat, lng, z); return { x: p.x - origin.x, y: p.y - origin.y }; };

  const layer = BASE_LAYERS[0];
  const zTile = Math.min(Math.floor(z), layer.maxNativeZoom);
  const f = 2 ** (z - zTile);
  const o = { x: origin.x / f, y: origin.y / f };
  const tiles: { x: number; y: number; dx: number; dy: number }[] = [];
  for (let x = Math.floor(o.x / TILE); x <= Math.floor((o.x + width / f - 1) / TILE); x++) {
    for (let y = Math.floor(o.y / TILE); y <= Math.floor((o.y + height / f - 1) / TILE); y++) {
      tiles.push({ x, y, dx: x * TILE - o.x, dy: y * TILE - o.y });
    }
  }
  const images = (await Promise.all(tiles.map(async t => ({
    ...t, img: await loadTile(layer.url.replace('{z}', String(zTile)).replace('{x}', String(t.x)).replace('{y}', String(t.y))),
  })))).filter(t => t.img);
  if (!images.length) return null;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  for (const { img, dx, dy } of images) ctx.drawImage(img!, dx * f, dy * f, TILE * f + 1, TILE * f + 1);

  const u = width / 700; // tamaño de trazos y textos, proporcional a la imagen
  for (const { s, n, ring } of drawn) {
    const p = ring.map(toCanvas);
    ctx.beginPath();
    p.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.closePath();
    ctx.setLineDash(s.included ? [] : [7 * u, 5 * u]);
    ctx.lineWidth = 4.5 * u;
    ctx.strokeStyle = '#0b0b0c';
    ctx.stroke();
    ctx.lineWidth = 2 * u;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.setLineDash([]);
    if (s.included) { ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fill(); }
    const cx = p.reduce((a, q) => a + q.x, 0) / p.length;
    const cy = p.reduce((a, q) => a + q.y, 0) / p.length;
    ctx.beginPath();
    ctx.arc(cx, cy, 16 * u, 0, 2 * Math.PI);
    ctx.fillStyle = s.included ? '#0b0b0c' : '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1.5 * u;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = s.included ? '#ffffff' : '#0b0b0c';
    ctx.font = `bold ${Math.round(18 * u)}px Helvetica, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), cx, cy + 1);
  }

  // Escala y norte
  const mpp = metersPerPixel(latC, z);
  const target = mpp * width * 0.18;
  const pow = 10 ** Math.floor(Math.log10(target));
  const meters = [5, 2, 1].map(k => k * pow).find(v => v <= target) ?? pow;
  const px = meters / mpp;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(18, height - 70, px + 24, 52);
  ctx.fillStyle = '#0b0b0c';
  ctx.fillRect(30, height - 34, px, 8);
  ctx.font = 'bold 22px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`${meters} m`, 30, height - 38);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(width - 70, 16, 52, 74);
  ctx.fillStyle = '#0b0b0c';
  ctx.beginPath();
  ctx.moveTo(width - 44, 24);
  ctx.lineTo(width - 30, 58);
  ctx.lineTo(width - 58, 58);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 22px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('N', width - 44, 62);

  try {
    return { image: canvas.toDataURL('image/jpeg', 0.85), width, height, attribution: 'Foto aérea 2021: IDECOR – Gobierno de Córdoba (CC BY-SA 4.0)' };
  } catch {
    return null; // la capa no mandó permisos (CORS): el plano a escala alcanza
  }
}
