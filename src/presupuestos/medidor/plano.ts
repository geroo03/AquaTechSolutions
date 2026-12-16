/**
 * Plano aproximado del techo, con estilo de plano de arquitectura (canvas, alta resolución):
 * grilla, rayado del área a impermeabilizar, parapetos, cotas con líneas de medida, norte, escala
 * gráfica, referencias y rótulo con los datos del presupuesto. La misma imagen va al panel y al PDF.
 */
import type { Measure } from './calculo';
import { bounds, centroid, planShapes, type PlanShape } from './croquis';

export interface PlanMeta { client: string; address: string; number: string; date: string }
export interface PlanImage { image: string; width: number; height: number }

const INK = '#0b0b0c';
const GRAPHITE = '#3a3a3f';
const MUTED = '#6e6e75';
const LINE = '#d4d4d8';
const GRID = '#ececee';
const W = 2400;
const H = 1600;
const STRIP = 300; // franja de abajo: referencias y rótulo
const FRAME = 28;
const SANS = '"Inter Variable", Inter, Helvetica, Arial, sans-serif';
const HEAD = '"Montserrat Variable", Montserrat, Helvetica, Arial, sans-serif';

type Pt = [number, number];
const fmt = (n: number, d = 2) => n.toLocaleString('es-AR', { maximumFractionDigits: d, minimumFractionDigits: n < 10 ? Math.min(d, 2) : 0 });

/** Anillo con orientación horaria en pantalla (para saber de qué lado está "afuera"). */
const signedArea = (p: Pt[]) => p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2;

/** Polígono desplazado hacia adentro `d` píxeles (unión en inglete: alcanza para techos). */
function inset(p: Pt[], d: number): Pt[] {
  const s = Math.sign(signedArea(p)) || 1;
  const lines = p.map((a, i) => {
    const b = p[(i + 1) % p.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const n: Pt = [(-(b[1] - a[1]) / len) * s, ((b[0] - a[0]) / len) * s];
    return [[a[0] + n[0] * d, a[1] + n[1] * d], [b[0] + n[0] * d, b[1] + n[1] * d]] as [Pt, Pt];
  });
  return lines.map((l, i) => {
    const m = lines[(i + lines.length - 1) % lines.length];
    const [p1, p2] = m; const [p3, p4] = l;
    const den = (p1[0] - p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] - p4[0]);
    if (Math.abs(den) < 1e-9) return l[0];
    const t = ((p1[0] - p3[0]) * (p3[1] - p4[1]) - (p1[1] - p3[1]) * (p3[0] - p4[0])) / den;
    return [p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])];
  });
}

function hatch(ctx: CanvasRenderingContext2D) {
  const c = document.createElement('canvas');
  c.width = c.height = 22;
  const t = c.getContext('2d')!;
  t.strokeStyle = '#9a9aa1';
  t.lineWidth = 1.6;
  t.beginPath();
  t.moveTo(0, 22); t.lineTo(22, 0);
  t.moveTo(-6, 6); t.lineTo(6, -6);
  t.moveTo(16, 28); t.lineTo(28, 16);
  t.stroke();
  return ctx.createPattern(c, 'repeat')!;
}

const path = (ctx: CanvasRenderingContext2D, p: Pt[]) => {
  ctx.beginPath();
  p.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
  ctx.closePath();
};

/** Cota de un lado: línea de medida paralela, líneas de extensión, marcas a 45° y el valor encima. */
function dimension(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, sign: number, meters: number, offset: number) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 70) return;
  // Normal hacia afuera según el sentido del polígono (sirve también en los lados de adentro de una L)
  const n: Pt = [(b[1] - a[1]) / len * sign, -(b[0] - a[0]) / len * sign];
  const A: Pt = [a[0] + n[0] * offset, a[1] + n[1] * offset];
  const B: Pt = [b[0] + n[0] * offset, b[1] + n[1] * offset];
  ctx.strokeStyle = GRAPHITE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  // extensión (con un pequeño hueco junto al techo)
  ctx.moveTo(a[0] + n[0] * 10, a[1] + n[1] * 10); ctx.lineTo(A[0] + n[0] * 14, A[1] + n[1] * 14);
  ctx.moveTo(b[0] + n[0] * 10, b[1] + n[1] * 10); ctx.lineTo(B[0] + n[0] * 14, B[1] + n[1] * 14);
  ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]);
  ctx.stroke();
  // marcas de arquitectura a 45°
  const u: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const tick: Pt = [(u[0] + n[0]) * 9, (u[1] + n[1]) * 9];
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (const P of [A, B]) { ctx.moveTo(P[0] - tick[0], P[1] - tick[1]); ctx.lineTo(P[0] + tick[0], P[1] + tick[1]); }
  ctx.stroke();
  // valor
  let angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  if (angle > Math.PI / 2) angle -= Math.PI;
  if (angle < -Math.PI / 2) angle += Math.PI;
  const tx = (A[0] + B[0]) / 2 + n[0] * 22;
  const ty = (A[1] + B[1]) / 2 + n[1] * 22;
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(angle);
  ctx.font = `600 30px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const text = `${meters.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`;
  const tw = ctx.measureText(text).width + 16;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-tw / 2, -20, tw, 40);
  ctx.fillStyle = INK;
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

/** La "Λ" del logo (mismo trazo que LogoMark en Brand.tsx), en una caja de 40 × 40. */
function logoMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const s = size / 40;
  const pts: Pt[] = [[20, 4], [37, 36], [28.6, 36], [20, 19.6], [11.4, 36], [3, 36]];
  ctx.fillStyle = INK;
  path(ctx, pts.map(([px, py]) => [x + px * s, y + py * s]));
  ctx.fill();
}

const inside = (p: Pt[], [x, y]: Pt) => {
  let ok = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) ok = !ok;
  }
  return ok;
};

/** Distancia al borde más cercano (negativa si el punto está afuera). */
function edgeDistance(p: Pt[], q: Pt) {
  let d = Infinity;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy));
  });
  return inside(p, q) ? d : -d;
}

/** Punto de adentro más lejos de los bordes (en una L no cae en la esquina). */
function interiorPoint(p: Pt[]): Pt | null {
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let best: Pt | null = null, bestD = 0;
  for (let i = 1; i < 48; i++) for (let j = 1; j < 48; j++) {
    const q: Pt = [x0 + ((x1 - x0) * i) / 48, y0 + ((y1 - y0) * j) / 48];
    const d = edgeDistance(p, q);
    if (d > bestD) { bestD = d; best = q; }
  }
  return best;
}

export async function planImage(measure: Measure, meta: PlanMeta): Promise<PlanImage | null> {
  const shapes = planShapes(measure);
  if (!shapes.length || typeof document === 'undefined') return null;
  try { await Promise.all([document.fonts.load(`600 30px ${SANS}`), document.fonts.load(`700 40px ${HEAD}`)]); } catch { /* sigue con Helvetica */ }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Área de dibujo (arriba) con lugar para las cotas
  const area = { x: FRAME + 20, y: FRAME + 20, w: W - 2 * FRAME - 40, h: H - 2 * FRAME - STRIP - 40 };
  const pad = 150;
  const b = bounds(shapes);
  const wm = Math.max(b.maxX - b.minX, 1);
  const hm = Math.max(b.maxY - b.minY, 1);
  const padBottom = pad + 70; // abajo va la escala gráfica: que no la pise la última cota
  const scale = Math.min((area.w - 2 * pad) / wm, (area.h - pad - padBottom) / hm, 220); // px por metro (tope: techos chicos no quedan gigantes)
  const ox = area.x + (area.w - wm * scale) / 2;
  const oy = area.y + pad + (area.h - pad - padBottom - hm * scale) / 2;
  const toPx = ([x, y]: Pt): Pt => [ox + (x - b.minX) * scale, oy + (b.maxY - y) * scale];

  // Grilla de 1, 2, 5 o 10 m
  const step = [1, 2, 5, 10, 20].find(m => m * scale >= 60) ?? 50;
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.w, area.h);
  ctx.clip();
  ctx.strokeStyle = GRID;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const gx0 = Math.floor((b.minX - (ox - area.x) / scale) / step) * step;
  for (let gx = gx0; ox + (gx - b.minX) * scale <= area.x + area.w; gx += step) { const x = ox + (gx - b.minX) * scale; ctx.moveTo(x, area.y); ctx.lineTo(x, area.y + area.h); }
  const gy0 = Math.ceil((b.maxY + (oy - area.y) / scale) / step) * step;
  for (let gy = gy0; oy + (b.maxY - gy) * scale <= area.y + area.h; gy -= step) { const y = oy + (b.maxY - gy) * scale; ctx.moveTo(area.x, y); ctx.lineTo(area.x + area.w, y); }
  ctx.stroke();
  ctx.restore();

  const pattern = hatch(ctx);
  const drawnShapes = shapes.map(s => ({ s, px: s.points.map(toPx) }));

  // Sectores
  for (const { s, px } of drawnShapes) {
    path(ctx, px);
    if (s.sector.included) {
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.fillStyle = pattern;
      ctx.fill();
      ctx.setLineDash([]);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      ctx.lineJoin = 'miter';
      ctx.stroke();
      // Parapeto: muro doble (unos 15 cm) donde va la babeta
      if (s.sector.parapet > 0 && s.sector.babeta > 0) {
        const wall = Math.max(0.15 * scale, 9);
        path(ctx, inset(px, wall));
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.setLineDash([18, 12]);
      ctx.strokeStyle = MUTED;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Cotas
  for (const { s, px } of drawnShapes) {
    const sign = Math.sign(signedArea(px)) || 1;
    px.forEach((a, i) => dimension(ctx, a, px[(i + 1) % px.length], sign, s.sides[i], 58));
  }

  // Etiquetas de cada sector
  for (const { s, px } of drawnShapes) {
    let [cx, cy] = interiorPoint(px) ?? toPx(centroid(s.points));
    const name = s.sector.name.trim() || `Sector ${s.n}`;
    const sub = s.sector.included ? (s.m2 !== null ? `${fmt(s.m2, 1)} m²` : '') : 'No incluido';
    ctx.font = `700 34px ${SANS}`;
    const w1 = ctx.measureText(name).width;
    ctx.font = `600 30px ${SANS}`;
    const w2 = ctx.measureText(sub).width;
    const bw = Math.max(w1, w2) + 120;
    const bh = 104;
    const fits = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]
      .every(([kx, ky]) => edgeDistance(px, [cx + (kx * (bw + 24)) / 2, cy + (ky * (bh + 24)) / 2]) > 0);
    if (!fits) {
      // Sector chico: la etiqueta va abajo, pasando la cota
      const xs = px.map(p => p[0]);
      cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      cy = Math.max(...px.map(p => p[1])) + 58 + 40 + bh / 2;
    }
    {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = s.sector.included ? INK : '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - bw / 2 + 44, cy, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = s.sector.included ? '#ffffff' : INK;
      ctx.font = `700 26px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(s.n), cx - bw / 2 + 44, cy + 1);
      ctx.textAlign = 'left';
      ctx.fillStyle = INK;
      ctx.font = `700 34px ${SANS}`;
      ctx.fillText(name, cx - bw / 2 + 84, cy - 18);
      ctx.fillStyle = s.sector.included ? GRAPHITE : MUTED;
      ctx.font = `600 30px ${SANS}`;
      ctx.fillText(sub, cx - bw / 2 + 84, cy + 22);
    }
  }

  // Norte
  const nx = area.x + area.w - 70;
  const ny = area.y + 40;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(nx, ny + 56, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = INK;
  path(ctx, [[nx, ny + 14], [nx + 22, ny + 86], [nx, ny + 70], [nx - 22, ny + 86]]);
  ctx.fill();
  ctx.font = `700 32px ${HEAD}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('N', nx, ny + 2);

  // Escala gráfica: 4 tramos alternados
  const target = (area.w * 0.22) / scale;
  const pow = 10 ** Math.floor(Math.log10(target));
  const total = [5, 2, 1].map(k => k * pow).find(v => v <= target) ?? pow;
  const seg = (total / 4) * scale;
  const sx = area.x + 30;
  const sy = area.y + area.h - 40;
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : INK;
    ctx.fillRect(sx + i * seg, sy, seg, 14);
    ctx.strokeRect(sx + i * seg, sy, seg, 14);
  }
  ctx.fillStyle = INK;
  ctx.font = `600 26px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('0', sx, sy - 8);
  ctx.fillText(`${fmt(total / 2)}`, sx + 2 * seg, sy - 8);
  ctx.fillText(`${fmt(total)} m`, sx + 4 * seg, sy - 8);

  // Marco de la hoja
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.strokeRect(FRAME, FRAME, W - 2 * FRAME, H - 2 * FRAME);
  const stripY = H - FRAME - STRIP;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(FRAME, stripY); ctx.lineTo(W - FRAME, stripY);
  const tbX = W - FRAME - 1000;
  ctx.moveTo(tbX, stripY); ctx.lineTo(tbX, H - FRAME);
  ctx.stroke();

  // Referencias
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = MUTED;
  ctx.font = `700 24px ${SANS}`;
  ctx.fillText('REFERENCIAS', FRAME + 40, stripY + 46);
  const refs: [string, (x: number, y: number) => void][] = [
    ['Área a impermeabilizar', (x, y) => { ctx.fillStyle = pattern; ctx.fillRect(x, y - 22, 80, 44); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeRect(x, y - 22, 80, 44); }],
    ['Parapeto (lleva babeta)', (x, y) => { ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + 80, y - 8); ctx.stroke(); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x + 80, y + 8); ctx.stroke(); }],
    ['No incluido en el trabajo', (x, y) => { ctx.strokeStyle = MUTED; ctx.lineWidth = 4; ctx.setLineDash([14, 10]); ctx.strokeRect(x, y - 22, 80, 44); ctx.setLineDash([]); }],
  ];
  refs.forEach(([text, draw], i) => {
    const y = stripY + 112 + i * 64;
    draw(FRAME + 40, y);
    ctx.fillStyle = GRAPHITE;
    ctx.font = `500 28px ${SANS}`;
    ctx.textAlign = 'left';
    ctx.fillText(text, FRAME + 150, y);
  });
  const total2 = shapes.filter(s => s.sector.included).reduce((a, s) => a + (s.m2 ?? 0), 0);
  ctx.fillStyle = INK;
  ctx.font = `700 30px ${SANS}`;
  ctx.fillText(`Total a impermeabilizar: ${fmt(total2, 1)} m²`, FRAME + 560, stripY + 112);
  ctx.fillStyle = MUTED;
  ctx.font = `500 24px ${SANS}`;
  ctx.fillText(`Incluye babetas y ${Math.round(measure.margin * 100)}% de margen.`, FRAME + 560, stripY + 152);
  ctx.fillText('Medidas aproximadas, sobre foto aérea o', FRAME + 560, stripY + 200);
  ctx.fillText('tomadas en obra. Se verifican al empezar.', FRAME + 560, stripY + 232);

  // Rótulo
  const tx = tbX + 36;
  logoMark(ctx, tx, stripY + 30, 74);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 40px ${HEAD}`;
  ctx.fillText('AQUATECH', tx + 92, stripY + 72);
  ctx.fillStyle = MUTED;
  ctx.font = `600 20px ${SANS}`;
  ctx.fillText('SOLUTIONS · IMPERMEABILIZACIONES', tx + 94, stripY + 100);
  ctx.textAlign = 'right';
  ctx.fillStyle = INK;
  ctx.font = `800 34px ${HEAD}`;
  ctx.fillText('PLANO DEL TECHO', W - FRAME - 36, stripY + 72);
  ctx.fillStyle = MUTED;
  ctx.font = `600 22px ${SANS}`;
  ctx.fillText('APROXIMADO · ESCALA GRÁFICA', W - FRAME - 36, stripY + 100);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tbX, stripY + 128); ctx.lineTo(W - FRAME, stripY + 128);
  ctx.moveTo(tbX, stripY + 214); ctx.lineTo(W - FRAME, stripY + 214);
  ctx.moveTo(tbX + 560, stripY + 214); ctx.lineTo(tbX + 560, H - FRAME);
  ctx.stroke();
  const cell = (label: string, value: string, x: number, y: number, maxW: number) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = MUTED;
    ctx.font = `700 18px ${SANS}`;
    ctx.fillText(label, x, y);
    ctx.fillStyle = INK;
    ctx.font = `600 28px ${SANS}`;
    let v = value || '—';
    while (ctx.measureText(v).width > maxW && v.length > 4) v = `${v.slice(0, -2)}…`;
    ctx.fillText(v, x, y + 36);
  };
  cell('CLIENTE', meta.client, tx, stripY + 158, 440);
  cell('DIRECCIÓN DE LA OBRA', meta.address, tx + 470, stripY + 158, 470);
  cell('PRESUPUESTO N°', meta.number, tx, stripY + 244, 500);
  cell('FECHA', meta.date, tx + 560, stripY + 244, 380);

  return { image: canvas.toDataURL('image/png'), width: W, height: H };
}
