/**
 * "Medir techo" (opcional): sectores dibujados sobre la foto aérea o cargados a mano (largo × ancho),
 * con inclinación, babeta y margen. "Cargar al presupuesto" pone una línea de mano de obra por sector.
 * Se carga solo al abrirlo (lazy): el resto del panel no lo necesita.
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { LoaderCircle, Plus, Ruler, Trash2 } from 'lucide-react';
import { PRESETS, parseNumber } from '../model';
import {
  INCLINACION_POR_DEFECTO, babetaArea, newMeasure, newSector, quotableSectors, realArea, roundHalf, sanitizeMeasure,
  sectorErrors, sectorM2, sectorWarnings, totalQuoteM2, type Measure, type Sector,
} from './calculo';

const Mapa = lazy(() => import('./Mapa'));

const field = 'mt-1.5 w-full rounded-2xl bg-paper ring-1 ring-line px-4 py-3 text-[15px] text-ink placeholder:text-muted outline-none focus:ring-2 focus:ring-ink';
const labelText = 'text-sm font-medium text-ink';
const btn = 'inline-flex items-center justify-center gap-2 rounded-full font-semibold text-sm min-h-11 px-5 disabled:opacity-50';
const dark = `${btn} bg-ink text-white hover:bg-graphite`;
const light = `${btn} bg-white text-ink ring-1 ring-line hover:bg-mist`;
const m2 = (n: number) => `${n.toLocaleString('es-AR', { maximumFractionDigits: 1 })} m²`;

const SLOPES = [
  { label: 'Losa / terraza (2°)', value: 2 },
  { label: 'Chapa poca pendiente (10°)', value: 10 },
  { label: 'Techo inclinado (20°)', value: 20 },
  { label: 'Teja / mucha pendiente (30°)', value: 30 },
];

/** Campo numérico que deja escribir "12,5" tranquilo y avisa el número cuando se puede leer. */
function NumberField({ label, value, onChange, suffix, hint }: { label: string; value: number; onChange: (n: number) => void; suffix?: string; hint?: string }) {
  const show = (n: number) => (Number.isFinite(n) && n !== 0 ? String(Math.round(n * 100) / 100).replace('.', ',') : '');
  const [text, setText] = useState(() => show(value));
  useEffect(() => { if (parseNumber(text) !== value) setText(show(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <label className={labelText}>{label}{hint && <span className="text-muted font-normal"> {hint}</span>}
      <span className="relative block">
        <input value={text} inputMode="decimal" maxLength={8} placeholder="0"
          onChange={e => { setText(e.target.value); onChange(parseNumber(e.target.value)); }}
          className={`${field} ${suffix ? 'pr-12' : ''}`} />
        {suffix && <span className="absolute right-4 top-[calc(50%+3px)] -translate-y-1/2 text-muted text-sm" aria-hidden="true">{suffix}</span>}
      </span>
    </label>
  );
}

function SectorCard({ sector, n, margin, onChange, onRemove }: { sector: Sector; n: number; margin: number; onChange: (s: Sector) => void; onRemove: () => void }) {
  const drawn = Boolean(sector.polygon);
  const errors = sectorErrors(sector);
  const total = sectorM2(sector, margin);
  const set = (patch: Partial<Sector>) => onChange({ ...sector, ...patch });
  const setManual = (length: number, width: number) =>
    set({ manual: { length, width }, planArea: length * width, parapet: sector.parapetEdited ? sector.parapet : Math.round(2 * (length + width) * 10) / 10 });
  const slopePreset = SLOPES.some(s => s.value === sector.slope);
  return (
    <li className={`rounded-2xl ring-1 ring-line p-4 ${sector.included ? '' : 'bg-paper'}`} data-sector={n}>
      <div className="flex items-center gap-3">
        <span className={`w-7 h-7 shrink-0 rounded-full text-xs font-bold flex items-center justify-center ${sector.included ? 'bg-ink text-white' : 'bg-line text-graphite'}`} aria-hidden="true">{n}</span>
        <label className="sr-only" htmlFor={`sector-${sector.id}`}>Nombre del sector {n}</label>
        <input id={`sector-${sector.id}`} value={sector.name} onChange={e => set({ name: e.target.value })} maxLength={60}
          className="min-w-0 flex-1 rounded-xl bg-paper ring-1 ring-line px-3 py-2 text-[15px] font-semibold outline-none focus:ring-2 focus:ring-ink" />
        <button type="button" onClick={onRemove} className="w-10 h-10 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-paper" aria-label={`Quitar ${sector.name}`}>
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" className="w-5 h-5 accent-ink" checked={sector.included} onChange={e => set({ included: e.target.checked })} />
        Entra en el presupuesto
      </label>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {drawn ? (
          <p className="col-span-2 text-sm text-graphite">Dibujado en el mapa: <strong className="text-ink">{m2(sector.planArea)}</strong> en planta.</p>
        ) : (
          <>
            <NumberField label="Largo" suffix="m" value={sector.manual?.length ?? 0} onChange={v => setManual(v, sector.manual?.width ?? 0)} />
            <NumberField label="Ancho" suffix="m" value={sector.manual?.width ?? 0} onChange={v => setManual(sector.manual?.length ?? 0, v)} />
          </>
        )}
        <label className={`${labelText} col-span-2`}>Inclinación
          <select value={slopePreset ? String(sector.slope) : 'otra'} className={field}
            onChange={e => set({ slope: e.target.value === 'otra' ? (slopePreset ? 15 : sector.slope) : Number(e.target.value) })}>
            {SLOPES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
            <option value="otra">Otra…</option>
          </select>
        </label>
        {!slopePreset && <div className="col-span-2"><NumberField label="Grados" suffix="°" value={sector.slope} onChange={v => set({ slope: v })} /></div>}
        <NumberField label="Largo con parapeto" hint="(babeta)" suffix="m" value={sector.parapet} onChange={v => set({ parapet: v, parapetEdited: true })} />
        <NumberField label="Alto de babeta" suffix="m" value={sector.babeta} onChange={v => set({ babeta: v })} />
      </div>
      {errors.length > 0 ? (
        <p className="mt-3 text-sm text-graphite">{errors[0]}</p>
      ) : (
        <p className="mt-3 text-sm text-graphite">
          {m2(realArea(sector))} de techo{sector.parapet > 0 && sector.babeta > 0 ? ` + ${m2(babetaArea(sector))} de babeta` : ''} + {Math.round(margin * 100)}% ={' '}
          <strong className="text-ink">{m2(roundHalf(total ?? 0))}</strong>
        </p>
      )}
      {sectorWarnings(sector).map(w => <p key={w} className="mt-2 text-xs text-muted">{w}</p>)}
    </li>
  );
}

interface Props {
  initial?: Measure;
  address: string;
  onChange: (m: Measure) => void;
  onApply: (m: Measure) => void;
  onClose: () => void;
}

export default function MedirTecho({ initial, address, onChange, onApply, onClose }: Props) {
  const [measure, setMeasure] = useState<Measure>(() => {
    const m = sanitizeMeasure(initial) ?? newMeasure();
    return m.work ? m : { ...m, work: PRESETS.mano[0].description, price: PRESETS.mano[0].price };
  });
  const [showMap, setShowMap] = useState(true);
  const update = (patch: Partial<Measure>) => {
    const next = { ...measure, ...patch };
    setMeasure(next);
    onChange(next);
  };
  const setSector = (id: string, s: Sector) => update({ sectors: measure.sectors.map(x => (x.id === id ? s : x)) });
  const quotable = quotableSectors(measure);
  const total = totalQuoteM2(measure);
  const works = PRESETS.mano.filter(p => p.unit === 'm²');

  return (
    <div className="p-5 sm:p-7 space-y-5">
      <div>
        <h2 className="font-headline text-xl font-bold flex items-center gap-2"><Ruler size={20} aria-hidden="true" /> Medir techo</h2>
        <p className="mt-1 text-sm text-muted">Opcional. Dibujá cada parte del techo sobre la foto aérea o cargá largo × ancho. Se suman la inclinación, las babetas y el margen, y cada sector va como una línea de mano de obra.</p>
      </div>

      <div className="flex rounded-full bg-paper ring-1 ring-line p-1 w-fit" role="group" aria-label="Cómo medir">
        <button type="button" aria-pressed={showMap} onClick={() => setShowMap(true)} className={`min-h-9 px-4 rounded-full text-sm font-semibold ${showMap ? 'bg-ink text-white' : 'text-graphite'}`}>Sobre el mapa</button>
        <button type="button" aria-pressed={!showMap} onClick={() => setShowMap(false)} className={`min-h-9 px-4 rounded-full text-sm font-semibold ${!showMap ? 'bg-ink text-white' : 'text-graphite'}`}>Largo × ancho</button>
      </div>

      {showMap && (
        <Suspense fallback={<p className="flex items-center gap-2 text-sm text-muted"><LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> Cargando mapa…</p>}>
          <Mapa sectors={measure.sectors} onChange={sectors => update({ sectors })} center={measure.center} onCenter={center => update({ center })} address={address} />
        </Suspense>
      )}

      <section aria-labelledby="t-sectores" className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="t-sectores" className="font-headline font-bold">Sectores</h3>
          {measure.sectors.length > 0 && <p className="text-sm text-graphite">Total: <strong className="text-ink" data-medidor-total>{m2(total)}</strong></p>}
        </div>
        {measure.sectors.length === 0 && <p className="text-sm text-muted">{showMap ? 'Todavía no hay sectores: tocá "Dibujar sector".' : 'Agregá un sector y cargá sus medidas.'}</p>}
        <ol className="space-y-3">
          {measure.sectors.map((s, i) => (
            <SectorCard key={s.id} sector={s} n={i + 1} margin={measure.margin} onChange={next => setSector(s.id, next)}
              onRemove={() => update({ sectors: measure.sectors.filter(x => x.id !== s.id) })} />
          ))}
        </ol>
        <button type="button" className={light} onClick={() => update({ sectors: [...measure.sectors, newSector(measure.sectors.length + 1, { slope: INCLINACION_POR_DEFECTO, manual: { length: 0, width: 0 } })] })}>
          <Plus size={16} aria-hidden="true" /> Agregar sector a mano
        </button>
      </section>

      <section aria-labelledby="t-cargar" className="rounded-2xl bg-paper ring-1 ring-line p-4 space-y-3">
        <h3 id="t-cargar" className="font-headline font-bold">Qué trabajo va</h3>
        <div className="grid sm:grid-cols-[1fr_160px_120px] gap-3">
          <label className={labelText}>Trabajo
            <select value={measure.work} className={field} onChange={e => {
              const preset = works.find(p => p.description === e.target.value);
              update({ work: e.target.value, price: preset?.price || measure.price });
            }}>
              {works.map(p => <option key={p.description}>{p.description}</option>)}
              {!works.some(p => p.description === measure.work) && <option>{measure.work}</option>}
            </select>
          </label>
          <label className={labelText}>Precio por m²
            <span className="relative block">
              <span className="absolute left-4 top-[calc(50%+3px)] -translate-y-1/2 text-muted" aria-hidden="true">$</span>
              <input value={measure.price} onChange={e => update({ price: e.target.value })} inputMode="decimal" maxLength={12} className={`${field} pl-8`} />
            </span>
          </label>
          <NumberField label="Margen" suffix="%" value={Math.round(measure.margin * 100)} onChange={v => update({ margin: Math.max(0, v) / 100 })} />
        </div>
        <p className="text-xs text-muted">El margen cubre solapes y desperdicio. Cada sector se redondea hacia arriba a medio metro.</p>
      </section>

      <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
        <button type="button" className={light} onClick={onClose}>Cerrar</button>
        <button type="button" className={dark} disabled={quotable.length === 0} onClick={() => onApply(measure)}>
          Cargar {quotable.length ? `${m2(total)} ` : ''}al presupuesto
        </button>
      </div>
    </div>
  );
}
