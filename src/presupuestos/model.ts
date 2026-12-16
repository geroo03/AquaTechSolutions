/**
 * Datos y cálculos del panel de presupuestos. Se guardan en la nube con la cuenta de Martín (cloud.ts):
 * la dirección y el CUIT no están en el código del sitio.
 */
import { EMAIL, PHONE_DISPLAY } from '../data/mockData';

/** Unidad libre: las de UNITS son sugerencias (en materiales se puede escribir cualquiera) */
import type { Measure } from './medidor/calculo';

export type Unit = string;
/** Sección del presupuesto: mano de obra o materiales */
export type Kind = 'mano' | 'material';
export type Status = 'borrador' | 'enviado' | 'aceptado' | 'rechazado';

export interface Line {
  id: string;
  description: string;
  detail: string;
  qty: string;
  unit: Unit;
  price: string;
  kind?: Kind; // los presupuestos anteriores no lo tienen: son mano de obra
  sector?: string; // la cargó el medidor de techos (id del sector): se reemplaza al volver a cargar la medición
}

export interface Budget {
  id: string;
  number: number;
  date: string; // AAAA-MM-DD
  client: { name: string; phone: string; address: string };
  lines: Line[];
  discount: string; // porcentaje
  work: string; // detalle del trabajo
  materialsIncluded?: boolean; // ya no se usa: se deduce de la sección Materiales
  materialsUnpriced?: boolean; // versión anterior: todos los materiales sin precio (hoy es por línea)
  warranty: string;
  validityDays: string;
  notes: string;
  status: Status;
  updatedAt: number;
  sentAt?: number; // cuándo pasó a "enviado" (los viejos no lo tienen: se usa la fecha del presupuesto)
  followedUpAt?: number; // último mensaje de seguimiento mandado desde el panel
  measure?: Measure; // medición del techo (opcional): sectores dibujados o a mano
}

export interface Issuer {
  address: string;
  cuit: string;
  phone: string;
  email: string;
  web: string;
}

export const UNITS: Record<Kind, Unit[]> = {
  mano: ['m²', 'ml', 'u', 'global'],
  material: ['u', 'rollos', 'baldes', 'latas', 'litros', 'kg', 'bolsas', 'm²', 'ml', 'global'],
};

/** Cómo se vende cada material (se elige de una lista para no confundir unidad con cantidad). El valor va en plural al PDF: "4 baldes". */
export const MATERIAL_UNITS: { value: Unit; label: string }[] = [
  { value: 'rollos', label: 'rollo' },
  { value: 'baldes', label: 'balde' },
  { value: 'latas', label: 'lata' },
  { value: 'litros', label: 'litro' },
  { value: 'kg', label: 'kilo (kg)' },
  { value: 'bolsas', label: 'bolsa' },
  { value: 'metros', label: 'metro' },
  { value: 'm²', label: 'metro cuadrado (m²)' },
  { value: 'u', label: 'unidad' },
];

/** Un material de la lista propia de Martín (se edita desde el panel y se guarda en su cuenta) */
export interface CatalogItem {
  id: string;
  description: string;
  unit: Unit;
  price: string;
}
export const KIND_LABEL: Record<Kind, string> = { mano: 'Mano de obra', material: 'Materiales' };
export const kindOf = (line: Line): Kind => line.kind ?? 'mano';
export const STATUSES: Status[] = ['borrador', 'enviado', 'aceptado', 'rechazado'];
export const STATUS_LABEL: Record<Status, string> = { borrador: 'Borrador', enviado: 'Enviado', aceptado: 'Aceptado', rechazado: 'Rechazado' };

/** Garantías por sistema confirmadas por Martín (ver WARRANTIES en mockData.ts) */
export const WARRANTY_OPTIONS = ['10 años', '5 años', '2 años', '15 años', '20 años', '25 años', 'Sin garantía'];

/**
 * Trabajos y materiales frecuentes. Los 4 primeros trabajos tienen los precios fijos de mano de obra
 * (techos vírgenes, 27/11/2026; los mismos de src/data/promo.ts). El resto lo completa Martín.
 */
export const PRESETS: Record<Kind, { description: string; unit: Unit; price: string }[]> = { mano: [
  { description: 'Impermeabilización con pintura', unit: 'm²', price: '10000' },
  { description: 'Impermeabilización con pintura y geotextil', unit: 'm²', price: '15000' },
  { description: 'Membrana asfáltica', unit: 'm²', price: '17000' },
  { description: 'Membrana asfáltica con geotextil y pintura', unit: 'm²', price: '20000' },
  { description: 'Reparación de filtración', unit: 'global', price: '' },
  { description: 'Tratamiento de humedad de cimientos', unit: 'ml', price: '' },
  { description: 'Impermeabilización de tanque / pileta', unit: 'u', price: '' },
  { description: 'Pintura exterior', unit: 'm²', price: '' },
], material: [
  { description: 'Membrana asfáltica con geotextil 4 mm', unit: 'rollos', price: '' },
  { description: 'Membrana asfáltica con aluminio', unit: 'rollos', price: '' },
  { description: 'Pintura poliuretánica', unit: 'baldes', price: '' },
  { description: 'Imprimación asfáltica', unit: 'litros', price: '' },
  { description: 'Venda / malla de refuerzo', unit: 'rollos', price: '' },
  { description: 'Membrana líquida', unit: 'baldes', price: '' },
  { description: 'Sellador', unit: 'u', price: '' },
] };

export const DEFAULT_ISSUER: Issuer = { address: '', cuit: '', phone: PHONE_DISPLAY, email: EMAIL, web: 'aquatechsolutions.com.ar' };

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/**
 * Ordena la unidad que se escribió a mano antes del selector: saca números ("baldes 2" → baldes,
 * "10 metros" → metros) y reconoce el singular ("balde" → baldes). Si solo había un número, queda "u".
 */
export function normalizeUnit(unit: string): Unit {
  const word = unit.replace(/[0-9.,]/g, '').trim();
  if (!word) return 'u';
  const lower = word.toLowerCase();
  const match = MATERIAL_UNITS.find(u => u.value.toLowerCase() === lower || u.label.toLowerCase() === lower || unitSingular(u.value).toLowerCase() === lower);
  return match ? match.value : word;
}

/** Lista inicial de materiales, sin precios: Martín la edita a su gusto */
export const defaultCatalog = (): CatalogItem[] => PRESETS.material.map(p => ({ id: uid(), ...p }));
export const newCatalogItem = (): CatalogItem => ({ id: uid(), description: '', unit: 'u', price: '' });

export const newLine = (preset?: Partial<Line>): Line => ({ id: uid(), description: '', detail: '', qty: '', unit: 'm²', price: '', ...preset });

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const newBudget = (number: number): Budget => ({
  id: uid(),
  number,
  date: today(),
  client: { name: '', phone: '', address: '' },
  lines: [newLine({ ...PRESETS.mano[0], kind: 'mano' })],
  discount: '',
  work: '',
  warranty: '10 años',
  validityDays: '30',
  notes: '',
  status: 'borrador',
  updatedAt: Date.now(),
});

/** "1.400,50" o "1400.5" → 1400.5 */
export function parseNumber(value: string): number {
  const clean = value.trim().replace(/\s|\$/g, '');
  if (!clean) return 0;
  const normalized = clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(clean) ? clean.replace(/\./g, '') : clean;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : 0;
}

/** Material sin precio cargado (o de un presupuesto viejo marcado "sin precios"): va "a cotizar" */
export const isToQuote = (budget: Budget, line: Line) => kindOf(line) === 'material' && (Boolean(budget.materialsUnpriced) || !parseNumber(line.price));

export const lineTotal = (line: Line) => (line.unit === 'global' && !line.qty.trim() ? 1 : parseNumber(line.qty)) * parseNumber(line.price);

/** El descuento se aplica solo a la mano de obra; los materiales van al costo. */
export function totals(budget: Budget) {
  const sumOf = (kind: Kind) => budget.lines.filter(l => kindOf(l) === kind).reduce((sum, line) => sum + lineTotal(line), 0);
  const labor = sumOf('mano');
  const listed = budget.lines.filter(l => kindOf(l) === 'material' && l.description.trim());
  // Material sin precio: se lista con su cantidad pero no suma (los precios varían y se cotizan al comprar)
  const toQuote = listed.filter(l => isToQuote(budget, l)).length;
  const materials = budget.lines.filter(l => kindOf(l) === 'material' && !isToQuote(budget, l)).reduce((sum, line) => sum + lineTotal(line), 0);
  const pct = Math.min(100, Math.max(0, parseNumber(budget.discount)));
  const discount = Math.round(labor * pct) / 100;
  return {
    labor, materials, pct, discount, total: labor - discount + materials,
    unpriced: toQuote > 0, // hay materiales a cotizar
    allUnpriced: toQuote > 0 && toQuote === listed.length, // todos los materiales están a cotizar
  };
}

const money = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
export const formatMoney = (n: number) => `$${money.format(n)}`;
export const formatQty = (line: Line) => (line.unit === 'global' ? (line.qty.trim() ? `${line.qty} gl.` : 'Global') : `${line.qty || 0} ${line.unit}`);
/** Para el precio unitario: "$4.500 / balde" */
export const unitSingular = (unit: Unit) => {
  const u = unit.trim();
  const known: Record<string, string> = { rollos: 'rollo', baldes: 'balde', latas: 'lata', litros: 'litro', bolsas: 'bolsa', metros: 'metro', unidades: 'unidad', u: 'unidad' };
  // "cajas" → "caja", "tachos" → "tacho"; lo demás queda como está
  return known[u.toLowerCase()] ?? (/^[a-záéíóúñ]+[ao]s$/i.test(u) ? u.slice(0, -1) : u);
};
export const formatNumber = (n: number) => String(n).padStart(4, '0');

export function formatDate(iso: string) {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

export function addDays(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Celular argentino → número para wa.me (549 + característica + número). Vacío si no se puede. */
export function waNumber(phone: string) {
  let digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('54')) digits = digits.slice(2);
  if (digits.startsWith('9')) digits = digits.slice(1);
  if (digits.startsWith('0')) digits = digits.slice(1);
  digits = digits.replace(/^(\d{2,4})15(\d{6,8})$/, (_, area: string, rest: string) => (area.length + rest.length === 10 ? area + rest : _));
  return digits.length === 10 ? `549${digits}` : '';
}

export const fileName = (budget: Budget) => {
  const name = budget.client.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
  return `Presupuesto-AquaTech-${formatNumber(budget.number)}${name ? `-${name}` : ''}.pdf`;
};

/** Al pasar a "enviado" se anota cuándo, para el seguimiento. */
export const withSentStamp = (b: Budget): Budget =>
  b.status === 'enviado' && !b.sentAt ? { ...b, sentAt: Date.now() } : b;

/** Días sin respuesta a partir de los cuales el panel sugiere escribirle al cliente */
export const FOLLOW_UP_DAYS = 5;
const DAY = 86_400_000;
const isoToTime = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d).getTime() : NaN;
};

/** Días desde el envío (o desde el último seguimiento) si el presupuesto sigue "enviado"; null si no corresponde. */
export function daysWaiting(b: Budget, now = Date.now()): number | null {
  if (b.status !== 'enviado') return null;
  const since = Math.max(b.sentAt ?? isoToTime(b.date), b.followedUpAt ?? 0);
  return Number.isFinite(since) ? Math.floor((now - since) / DAY) : null;
}
export const needsFollowUp = (b: Budget, now = Date.now()) => (daysWaiting(b, now) ?? -1) >= FOLLOW_UP_DAYS;

export function followUpText(b: Budget) {
  const first = b.client.name.trim().split(/\s+/)[0];
  return `Hola${first ? ` ${first}` : ''}, ¿cómo estás? Te escribo por el presupuesto N° ${formatNumber(b.number)} de AquaTech Solutions que te pasé el ${formatDate(b.date)}${totals(b).total ? ` por ${formatMoney(totals(b).total)}` : ''}. ¿Pudiste verlo? Si tenés alguna duda o querés ajustar algo, avisame.`;
}

/** Resumen de un mes (por la fecha del presupuesto). Los borradores sin datos no cuentan. */
export function monthSummary(budgets: Budget[], month: string /* AAAA-MM */) {
  const inMonth = budgets.filter(b => b.date.startsWith(month) && (b.client.name.trim() || b.client.address.trim() || totals(b).total > 0));
  const sent = inMonth.filter(b => b.status !== 'borrador');
  const accepted = inMonth.filter(b => b.status === 'aceptado');
  const sum = (list: Budget[]) => list.reduce((s, b) => s + totals(b).total, 0);
  return {
    made: inMonth.length,
    sent: sent.length,
    sentAmount: sum(sent),
    accepted: accepted.length,
    acceptedAmount: sum(accepted),
    rejected: inMonth.filter(b => b.status === 'rechazado').length,
    waiting: inMonth.filter(b => b.status === 'enviado').length,
    /** Aceptados sobre los que ya tienen respuesta o fueron enviados */
    rate: sent.length ? Math.round((accepted.length / sent.length) * 100) : null,
  };
}

export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
export const shiftMonth = (key: string, delta: number) => {
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1));
};
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const monthLabel = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};

/** Próximo número correlativo */
export const nextNumber = (budgets: Budget[]) => Math.max(0, ...budgets.map(b => b.number || 0)) + 1;

/** Copia de seguridad para pasar los presupuestos a otro dispositivo */
export const exportBackup = (budgets: Budget[], issuer: Issuer) => JSON.stringify({ app: 'aquatech-presupuestos', version: 1, budgets, issuer }, null, 2);

export function importBackup(text: string): { budgets: Budget[]; issuer?: Issuer } {
  const data = JSON.parse(text);
  if (data?.app !== 'aquatech-presupuestos' || !Array.isArray(data.budgets)) throw new Error('El archivo no es una copia de presupuestos de AquaTech.');
  return { budgets: data.budgets.filter((b: Budget) => b && b.id && Array.isArray(b.lines)), issuer: data.issuer };
}
