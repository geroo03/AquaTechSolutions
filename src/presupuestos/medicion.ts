/**
 * Medición que llega desde el medidor de techos (TechoScan) en el link del panel:
 *   /presupuestos/#medicion=<JSON en base64url>
 * Lo que va después del "#" no viaja a ningún servidor: queda en el navegador de Martín.
 * El panel arma un presupuesto nuevo (borrador) con el cliente, el trabajo y las líneas.
 */
import { newBudget, newLine, type Budget, type Kind, type Line } from './model';

export const HASH_KEY = 'medicion';
const MAX_LINEAS = 60;
const MAX_TEXTO = 300;

/** Formato que manda TechoScan (versión 1). */
export interface Medicion {
  app: 'techoscan';
  v: 1;
  cliente?: { nombre?: string; telefono?: string; direccion?: string };
  trabajo?: string[];
  lineas: { tipo: Kind; descripcion: string; detalle?: string; cantidad?: number | null; unidad?: string; precio?: number | null }[];
  garantia?: string;
  notas?: string;
}

const texto = (v: unknown, max = MAX_TEXTO) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const numeroATexto = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? String(v).replace('.', ',') : '');

export function decodeMedicion(encoded: string): Medicion {
  let data: unknown;
  try {
    const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), c => c.charCodeAt(0));
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error('El link de la medición está incompleto. Volvé a tocar "Pasar al panel" en el medidor.');
  }
  const m = data as Partial<Medicion> | null;
  if (!m || m.app !== 'techoscan' || m.v !== 1 || !Array.isArray(m.lineas)) {
    throw new Error('El link no tiene una medición del medidor de techos.');
  }
  return m as Medicion;
}

/** Presupuesto nuevo (borrador) con los datos de la medición. */
export function budgetFromMedicion(m: Medicion, number: number): Budget {
  const base = newBudget(number);
  const lines: Line[] = m.lineas.slice(0, MAX_LINEAS)
    .map(l => ({ l, kind: (l?.tipo === 'material' ? 'material' : 'mano') as Kind }))
    .map(({ l, kind }) => newLine({
      kind,
      description: texto(l?.descripcion, 120),
      detail: texto(l?.detalle),
      qty: numeroATexto(l?.cantidad),
      unit: texto(l?.unidad, 20) || (kind === 'material' ? 'u' : 'm²'),
      price: numeroATexto(l?.precio),
    }))
    .filter(l => l.description);
  const notes = [texto(m.notas, 600), 'Medición traída del medidor de techos.'].filter(Boolean).join('\n');
  return {
    ...base,
    client: { name: texto(m.cliente?.nombre, 120), phone: texto(m.cliente?.telefono, 40), address: texto(m.cliente?.direccion, 200) },
    lines: lines.length ? lines : base.lines,
    work: (Array.isArray(m.trabajo) ? m.trabajo : []).map(t => texto(t)).filter(Boolean).slice(0, MAX_LINEAS).join('\n'),
    warranty: texto(m.garantia, 120) || base.warranty,
    notes,
  };
}

let pendiente: { budget?: Budget; error?: string } | undefined;

/**
 * Medición del link (si hay), leída una sola vez por carga de página: la saca de la barra de direcciones
 * para no importarla dos veces y devuelve siempre el mismo presupuesto (React en modo estricto llama dos veces).
 */
export function pendingMedicion(number: number): { budget?: Budget; error?: string } {
  if (pendiente) return pendiente;
  pendiente = {};
  if (typeof window === 'undefined') return pendiente;
  const encoded = new URLSearchParams(window.location.hash.slice(1)).get(HASH_KEY);
  if (!encoded) return pendiente;
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  try {
    pendiente = { budget: budgetFromMedicion(decodeMedicion(encoded), number) };
  } catch (error) {
    pendiente = { error: error instanceof Error ? error.message : 'No se pudo leer la medición.' };
  }
  return pendiente;
}

/** Ya se importó: si se vuelve a montar el panel (otra sesión) no se repite. */
export const clearPendingMedicion = () => { pendiente = {}; };
