/**
 * Medidor de techos del panel: fórmulas puras, sin React ni Leaflet.
 * Vienen del medidor de TechoScan (docs/aquatech/03-especificacion-medidor.md de ese repo):
 *   m² de un sector = (área en planta / cos(inclinación) + largo con parapeto × alto de babeta) × (1 + margen)
 * y lo que se presupuesta va redondeado hacia arriba a 0,5 m² por sector.
 */
import { newLine, uid, type Budget, type Line } from '../model';

/** GeoJSON Polygon: [[[lng, lat], ...]] cerrado. */
export interface Polygon { type: 'Polygon'; coordinates: number[][][] }

export interface Sector {
  id: string;
  name: string;
  included: boolean;
  polygon: Polygon | null;
  /** m² en planta (del dibujo o largo × ancho) */
  planArea: number;
  /** grados: 2 en una losa */
  slope: number;
  /** metros de borde con parapeto (donde va babeta) */
  parapet: number;
  /** alto de la babeta, en metros */
  babeta: number;
  /** medidas a mano, cuando no hay dibujo */
  manual?: { length: number; width: number };
  /** el largo con parapeto se escribió a mano: el dibujo ya no lo pisa */
  parapetEdited?: boolean;
}

export interface Measure {
  center?: { lat: number; lng: number };
  /** margen a favor: 0,2 = 20% */
  margin: number;
  sectors: Sector[];
  /** trabajo de mano de obra que se cargó y su precio por m² */
  work: string;
  price: string;
}

export const MARGEN_POR_DEFECTO = 0.2;
export const BABETA_POR_DEFECTO = 0.3;
export const INCLINACION_POR_DEFECTO = 2;
export const LIMITES = { inclinacionMax: 60, babetaMax: 1.5 };
const EPSILON = 1e-9;

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export const newSector = (n: number, extra: Partial<Sector> = {}): Sector => ({
  id: uid(),
  name: `Sector ${n}`,
  included: true,
  polygon: null,
  planArea: 0,
  slope: INCLINACION_POR_DEFECTO,
  parapet: 0,
  babeta: BABETA_POR_DEFECTO,
  ...extra,
});

export const newMeasure = (): Measure => ({ margin: MARGEN_POR_DEFECTO, sectors: [], work: '', price: '' });

/** Errores que impiden calcular el sector, en castellano claro. Vacío = se puede calcular. */
export function sectorErrors(s: Sector): string[] {
  const errors: string[] = [];
  if (!finite(s.planArea) || s.planArea <= 0) errors.push('Dibujalo en el mapa o cargá largo y ancho.');
  if (!finite(s.slope) || s.slope < 0 || s.slope > LIMITES.inclinacionMax) errors.push('La inclinación va de 0° a 60°.');
  if (!finite(s.babeta) || s.babeta < 0 || s.babeta > LIMITES.babetaMax) errors.push('La babeta va de 0 a 1,5 m.');
  if (!finite(s.parapet) || s.parapet < 0) errors.push('El largo con parapeto no puede ser negativo (0 si no tiene).');
  return errors;
}

/** Avisos que no frenan el cálculo. */
export const sectorWarnings = (s: Sector) =>
  finite(s.slope) && s.slope > 30 ? ['Con tanta pendiente, verificala en obra: 5° de diferencia cambian mucho los m².'] : [];

export const realArea = (s: Sector) => s.planArea / Math.cos((s.slope * Math.PI) / 180);
export const babetaArea = (s: Sector) => s.parapet * s.babeta;

/** m² del sector con margen, sin redondear. null si no se puede calcular. */
export function sectorM2(s: Sector, margin: number): number | null {
  if (!finite(margin) || margin < 0 || sectorErrors(s).length) return null;
  return (realArea(s) + babetaArea(s)) * (1 + margin);
}

/** Hacia arriba a 0,5 m² (134,47 → 134,5), sin que un resto de coma flotante sume medio metro. */
export const roundHalf = (m2: number) => Math.ceil(m2 * 2 - EPSILON) / 2 || 0;

/** m² que van al presupuesto para el sector. */
export const sectorQuoteM2 = (s: Sector, margin: number) => {
  const m2 = sectorM2(s, margin);
  return m2 === null ? null : roundHalf(m2);
};

/** Total a presupuestar: suma de los m² ya redondeados de los sectores incluidos. */
export const totalQuoteM2 = (m: Measure) =>
  m.sectors.filter(s => s.included).reduce((sum, s) => sum + (sectorQuoteM2(s, m.margin) ?? 0), 0);

/** Sectores que entran en el presupuesto (incluidos y con medidas completas). */
export const quotableSectors = (m: Measure) => m.sectors.filter(s => s.included && sectorQuoteM2(s, m.margin));

const formatM2 = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 });

/**
 * Carga la medición en el presupuesto: una línea de mano de obra por sector (con `sector`), que reemplaza
 * las que se habían cargado antes desde el medidor. Las líneas escritas a mano no se tocan, salvo la
 * línea vacía con la que arranca un presupuesto nuevo.
 */
export function applyMeasure(budget: Budget, measure: Measure): Budget {
  const generated: Line[] = quotableSectors(measure).map(s => newLine({
    kind: 'mano',
    description: measure.work,
    detail: s.name,
    qty: String(sectorQuoteM2(s, measure.margin)).replace('.', ','),
    unit: 'm²',
    price: measure.price,
    sector: s.id,
  }));
  const untouched = (l: Line) => (l.kind ?? 'mano') === 'mano' && !l.qty.trim() && !l.detail.trim();
  const kept = budget.lines.filter(l => !l.sector && !(budget.lines.length && untouched(l) && generated.length));
  const firstMaterial = kept.findIndex(l => l.kind === 'material');
  const lines = firstMaterial < 0 ? [...kept, ...generated] : [...kept.slice(0, firstMaterial), ...generated, ...kept.slice(firstMaterial)];
  const total = generated.reduce((sum, l) => sum + Number(l.qty.replace(',', '.')), 0);
  const summary = `Superficie medida: ${formatM2(total)} m² en ${generated.length} ${generated.length === 1 ? 'sector' : 'sectores'} (${generated.map(l => l.detail).join(', ')}), con babetas y ${Math.round(measure.margin * 100)}% de margen.`;
  const work = budget.work.trim() && !budget.work.startsWith('Superficie medida:')
    ? budget.work
    : summary;
  return { ...budget, lines: lines.length ? lines : budget.lines, measure, work };
}

/** Normaliza lo que viene guardado (o de una versión vieja): nunca rompe el panel. */
export function sanitizeMeasure(raw: unknown): Measure | undefined {
  const m = raw as Partial<Measure> | null;
  if (!m || !Array.isArray(m.sectors)) return undefined;
  return {
    center: m.center && finite(m.center.lat) && finite(m.center.lng) ? { lat: m.center.lat, lng: m.center.lng } : undefined,
    margin: finite(m.margin) && m.margin >= 0 ? m.margin : MARGEN_POR_DEFECTO,
    work: typeof m.work === 'string' ? m.work : '',
    price: typeof m.price === 'string' ? m.price : '',
    sectors: m.sectors.filter(s => s && typeof s.id === 'string').map((s, i) => ({ ...newSector(i + 1), ...s })),
  };
}
