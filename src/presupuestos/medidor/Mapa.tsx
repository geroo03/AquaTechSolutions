/**
 * Mapa para dibujar los sectores del techo sobre la foto aérea de IDECOR (adaptado del medidor de TechoScan).
 * Se carga solo al tocar "Medir techo": Leaflet, geoman y turf no pesan en el panel.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import L from './leafletGlobal';
import '@geoman-io/leaflet-geoman-free';
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css';
import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, WMSTileLayer, useMap, useMapEvents } from 'react-leaflet';
import { Crosshair, LoaderCircle, Search } from 'lucide-react';
import { newSector, type Sector } from './calculo';
import {
  BASE_LAYERS, CORDOBA, MAX_ZOOM, PARCELS, inGranCordoba, latLngsToPolygon, polygonToLatLngs, searchAddress, type Place,
} from './geo';
import { polygonArea, polygonPerimeter } from './medidas';

const ZOOM = 19;
type Mode = 'dibujar' | 'editar' | 'borrar' | null;
type PmLayer = L.Polygon & { _sectorId?: string };

const style = (included: boolean): L.PathOptions => included
  ? { color: '#ffffff', weight: 3, fillColor: '#0b0b0c', fillOpacity: 0.35, dashArray: undefined }
  : { color: '#d4d4d8', weight: 2, fillColor: '#0b0b0c', fillOpacity: 0.1, dashArray: '6 6' };
const label = (n: number, included: boolean) =>
  `<span class="medidor-etiqueta${included ? '' : ' medidor-etiqueta--fuera'}">${n}</span>`;

const measures = (polygon: NonNullable<Sector['polygon']>) => ({ planArea: polygonArea(polygon), perimeter: polygonPerimeter(polygon) });

/** Sector con el dibujo nuevo: área del dibujo y, si no se escribió a mano, el parapeto sigue al perímetro. */
const withPolygon = (s: Sector, polygon: NonNullable<Sector['polygon']>): Sector => {
  const { planArea, perimeter } = measures(polygon);
  const { manual: _manual, ...rest } = s;
  return { ...rest, polygon, planArea, parapet: s.parapetEdited ? s.parapet : Math.round(perimeter * 10) / 10 };
};

/** Polígonos de los sectores con Leaflet a mano (geoman edita las mismas capas). El estado manda. */
function SectorsLayer({ sectors, onEdit, onRemove }: { sectors: Sector[]; onEdit: (id: string, latlngs: unknown) => void; onRemove: (id: string) => void }) {
  const map = useMap();
  const layers = useRef(new Map<string, PmLayer>());
  const cb = useRef({ onEdit, onRemove });
  cb.current = { onEdit, onRemove };

  useEffect(() => {
    const removed = (e: { layer?: PmLayer }) => { if (e.layer?._sectorId) cb.current.onRemove(e.layer._sectorId); };
    map.on('pm:remove', removed as L.LeafletEventHandlerFn);
    return () => { map.off('pm:remove', removed as L.LeafletEventHandlerFn); };
  }, [map]);

  useEffect(() => {
    const seen = new Set<string>();
    sectors.forEach((s, i) => {
      const latlngs = polygonToLatLngs(s.polygon);
      if (!latlngs.length) return;
      seen.add(s.id);
      let layer = layers.current.get(s.id);
      if (!layer || !map.hasLayer(layer)) {
        layer = L.polygon(latlngs, style(s.included)) as PmLayer;
        layer._sectorId = s.id;
        const created = layer;
        layer.on('pm:edit', () => cb.current.onEdit(s.id, created.getLatLngs()));
        layer.bindTooltip(label(i + 1, s.included), { permanent: true, direction: 'center', className: 'medidor-tooltip', interactive: false });
        layer.addTo(map);
        layers.current.set(s.id, layer);
      } else {
        if (JSON.stringify(latLngsToPolygon(layer.getLatLngs())) !== JSON.stringify(s.polygon)) layer.setLatLngs(latlngs);
        layer.setStyle(style(s.included));
        layer.setTooltipContent(label(i + 1, s.included));
      }
    });
    layers.current.forEach((layer, id) => {
      if (!seen.has(id)) { map.removeLayer(layer); layers.current.delete(id); }
    });
  }, [map, sectors]);

  useEffect(() => () => {
    layers.current.forEach(layer => map.removeLayer(layer));
    layers.current.clear();
  }, [map]);
  return null;
}

/** Modos de geoman manejados con los botones grandes (dedos en el techo, no mouse). */
function DrawControl({ mode, setMode, onCreate, finishRef }: { mode: Mode; setMode: (m: Mode) => void; onCreate: (latlngs: unknown) => void; finishRef: React.RefObject<(() => void) | null> }) {
  const map = useMap();
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const createRef = useRef(onCreate);
  createRef.current = onCreate;

  useEffect(() => {
    map.pm.setLang('es');
    map.pm.setGlobalOptions({
      allowSelfIntersection: false, snappable: true, snapDistance: 15,
      templineStyle: { color: '#ffffff', weight: 3 },
      hintlineStyle: { color: '#ffffff', weight: 2, dashArray: '5 5' },
      pathOptions: { color: '#ffffff', weight: 3, fillOpacity: 0.2 },
    } as L.PM.GlobalOptions);
    const created = (e: { layer: L.Polygon }) => {
      const latlngs = e.layer.getLatLngs();
      map.removeLayer(e.layer);
      createRef.current(latlngs);
      setMode(null);
    };
    const ended = () => { if (modeRef.current === 'dibujar' && !map.pm.Draw.getActiveShape()) setMode(null); };
    map.on('pm:create', created as unknown as L.LeafletEventHandlerFn);
    map.on('pm:drawend', ended);
    finishRef.current = () => { map.pm.finishDraw(); };
    return () => {
      map.off('pm:create', created as unknown as L.LeafletEventHandlerFn);
      map.off('pm:drawend', ended);
    };
  }, [map, setMode, finishRef]);

  useEffect(() => {
    const pm = map.pm;
    pm.disableDraw();
    if (pm.globalEditModeEnabled()) pm.disableGlobalEditMode();
    if (pm.globalRemovalModeEnabled()) pm.disableGlobalRemovalMode();
    if (mode === 'dibujar') pm.enableDraw('Polygon', { finishOn: null } as L.PM.DrawModeOptions);
    if (mode === 'editar') pm.enableGlobalEditMode({ allowSelfIntersection: false } as L.PM.EditModeOptions);
    if (mode === 'borrar') pm.enableGlobalRemovalMode();
  }, [map, mode]);
  return null;
}

function TrackCenter({ onMove, mapRef }: { onMove: (c: { lat: number; lng: number }) => void; mapRef: React.RefObject<L.Map | null> }) {
  const map = useMapEvents({
    moveend: e => {
      const c = (e.target as L.Map).getCenter();
      onMove({ lat: Math.round(c.lat * 1e6) / 1e6, lng: Math.round(c.lng * 1e6) / 1e6 });
    },
  });
  useEffect(() => { mapRef.current = map; }, [map, mapRef]);
  return null;
}

const btn = 'inline-flex items-center justify-center gap-2 rounded-full font-semibold text-sm min-h-11 px-4 disabled:opacity-50';
const dark = `${btn} bg-ink text-white hover:bg-graphite`;
const light = `${btn} bg-white text-ink ring-1 ring-line hover:bg-paper`;

interface Props {
  sectors: Sector[];
  onChange: (sectors: Sector[]) => void;
  center?: { lat: number; lng: number };
  onCenter: (c: { lat: number; lng: number }) => void;
  address: string;
}

export default function Mapa({ sectors, onChange, center, onCenter, address }: Props) {
  const [start] = useState(() => center ?? CORDOBA);
  const [layerId, setLayerId] = useState<'foto' | 'calles'>(() => (inGranCordoba(start.lat, start.lng) ? 'foto' : 'calles'));
  const [parcels, setParcels] = useState(true);
  const [mode, setMode] = useState<Mode>(null);
  const [query, setQuery] = useState(address);
  const [busy, setBusy] = useState<'' | 'buscar' | 'gps'>('');
  const [results, setResults] = useState<Place[]>([]);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(
    center ? null : { error: false, text: 'Buscá la dirección o tocá "Estoy en el techo" si estás en la obra.' },
  );
  const mapRef = useRef<L.Map | null>(null);
  const finishRef = useRef<(() => void) | null>(null);
  const sectorsRef = useRef(sectors);
  sectorsRef.current = sectors;
  const layer = BASE_LAYERS.find(l => l.id === layerId) ?? BASE_LAYERS[0];
  const drawn = sectors.some(s => s.polygon);

  const goTo = (p: { lat: number; lng: number }, text: string) => {
    mapRef.current?.setView([p.lat, p.lng], ZOOM);
    if (inGranCordoba(p.lat, p.lng)) setLayerId('foto');
    setResults([]);
    setMessage({ error: false, text });
  };

  const search = async (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim() || busy) return;
    setBusy('buscar');
    setMessage(null);
    try {
      const found = await searchAddress(query);
      if (!found.length) setMessage({ error: true, text: 'No encontramos esa dirección. Probá con calle y altura (ej.: "Caseros 1191"), agregá la localidad después de una coma, o mové el mapa a mano.' });
      else if (found.length === 1) goTo(found[0], `Centrado en ${found[0].label}. Si no es el techo, mové el mapa.`);
      else setResults(found);
    } catch (error) {
      setMessage({ error: true, text: error instanceof Error ? error.message : 'No se pudo buscar.' });
    } finally {
      setBusy('');
    }
  };

  const locate = () => {
    if (!('geolocation' in navigator)) return setMessage({ error: true, text: 'Este navegador no da la ubicación. Buscá la dirección.' });
    setBusy('gps');
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      pos => { setBusy(''); goTo({ lat: pos.coords.latitude, lng: pos.coords.longitude }, `Ubicación del celular (±${Math.round(pos.coords.accuracy)} m). Ajustá el mapa sobre el techo.`); },
      err => { setBusy(''); setMessage({ error: true, text: err.code === err.PERMISSION_DENIED ? 'No diste permiso de ubicación. Activalo en el navegador o buscá la dirección.' : 'No se pudo obtener la ubicación. Buscá la dirección.' }); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  };

  const created = (latlngs: unknown) => {
    const polygon = latLngsToPolygon(latlngs);
    if (!polygon) return;
    const list = sectorsRef.current;
    // El dibujo va al primer sector que todavía no tiene medidas; si no hay, a uno nuevo.
    const waiting = list.findIndex(s => !s.polygon && !(s.planArea > 0));
    onChange(waiting >= 0
      ? list.map((s, i) => (i === waiting ? withPolygon(s, polygon) : s))
      : [...list, withPolygon(newSector(list.length + 1), polygon)]);
  };
  const edited = (id: string, latlngs: unknown) => {
    const polygon = latLngsToPolygon(latlngs);
    onChange(sectorsRef.current.map(s => (s.id !== id ? s : polygon ? withPolygon(s, polygon) : { ...s, polygon: null, planArea: 0 })));
  };
  const removed = (id: string) => {
    onChange(sectorsRef.current.map(s => (s.id === id ? { ...s, polygon: null, planArea: 0 } : s)));
    setMode(null);
  };

  return (
    <div className="space-y-3">
      <form onSubmit={search} role="search" className="space-y-2">
        <label htmlFor="medidor-buscar" className="block text-sm font-medium">Dirección de la obra</label>
        <div className="flex gap-2">
          <input id="medidor-buscar" type="search" enterKeyHint="search" value={query} onChange={e => setQuery(e.target.value)}
            placeholder="Calle y altura, localidad" autoComplete="off"
            className="min-w-0 flex-1 rounded-2xl bg-paper ring-1 ring-line px-4 py-3 text-[15px] outline-none focus:ring-2 focus:ring-ink" />
          <button type="submit" className={dark} disabled={!query.trim() || Boolean(busy)} aria-label="Buscar dirección">
            {busy === 'buscar' ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <Search size={16} aria-hidden="true" />}
            <span className="max-sm:sr-only">Buscar</span>
          </button>
        </div>
        <button type="button" onClick={locate} className={`${light} w-full`} disabled={Boolean(busy)}>
          {busy === 'gps' ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <Crosshair size={16} aria-hidden="true" />}
          Estoy en el techo (usar mi ubicación)
        </button>
        {results.length > 0 && (
          <ul className="rounded-2xl ring-1 ring-line divide-y divide-line overflow-hidden" aria-label="Resultados">
            {results.map(r => (
              <li key={r.label}>
                <button type="button" onClick={() => goTo(r, `Centrado en ${r.label}. Si no es el techo, mové el mapa.`)} className="w-full text-left px-4 py-3 text-sm hover:bg-paper">
                  {r.label}
                </button>
              </li>
            ))}
          </ul>
        )}
        {message && <p role={message.error ? 'alert' : 'status'} className={`rounded-2xl px-4 py-2.5 text-sm ${message.error ? 'bg-ink text-white' : 'bg-paper ring-1 ring-line text-graphite'}`}>{message.text}</p>}
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-full bg-paper ring-1 ring-line p-1" role="group" aria-label="Capa del mapa">
          {BASE_LAYERS.map(l => (
            <button key={l.id} type="button" aria-pressed={l.id === layerId} onClick={() => setLayerId(l.id)}
              className={`min-h-9 px-4 rounded-full text-sm font-semibold ${l.id === layerId ? 'bg-ink text-white' : 'text-graphite'}`}>{l.name}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 min-h-11 px-1 text-sm font-medium">
          <input type="checkbox" className="w-5 h-5 accent-ink" checked={parcels} onChange={e => setParcels(e.target.checked)} /> Lotes
        </label>
      </div>

      <div data-medidor-mapa>
      <MapContainer center={[start.lat, start.lng]} zoom={ZOOM} maxZoom={MAX_ZOOM} scrollWheelZoom={false}
        className="h-[20rem] sm:h-[26rem] w-full rounded-2xl ring-1 ring-line z-0">
        <TileLayer key={layer.id} url={layer.url} attribution={layer.attribution} maxNativeZoom={layer.maxNativeZoom} maxZoom={MAX_ZOOM} crossOrigin="anonymous" />
        {parcels && (
          <WMSTileLayer url={PARCELS.url} params={{ layers: PARCELS.layers, format: 'image/png', transparent: true }}
            opacity={PARCELS.opacity} minZoom={PARCELS.minZoom} maxZoom={MAX_ZOOM} attribution={PARCELS.attribution} crossOrigin="anonymous" />
        )}
        <SectorsLayer sectors={sectors} onEdit={edited} onRemove={removed} />
        <DrawControl mode={mode} setMode={setMode} onCreate={created} finishRef={finishRef} />
        <TrackCenter onMove={onCenter} mapRef={mapRef} />
      </MapContainer>
      </div>

      {mode === 'dibujar' ? (
        <div className="rounded-2xl bg-paper ring-1 ring-line p-3 space-y-2">
          <p className="text-sm text-graphite">Tocá cada esquina del techo. Para cerrar, tocá el primer punto o "Cerrar figura".</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={dark} onClick={() => finishRef.current?.()}>Cerrar figura</button>
            <button type="button" className={light} onClick={() => setMode(null)}>Cancelar</button>
          </div>
        </div>
      ) : mode ? (
        <div className="rounded-2xl bg-paper ring-1 ring-line p-3 space-y-2">
          <p className="text-sm text-graphite">{mode === 'editar' ? 'Arrastrá las esquinas para ajustar. Los m² se actualizan solos.' : 'Tocá el dibujo que querés borrar. El sector queda para cargarlo a mano.'}</p>
          <button type="button" className={`${dark} w-full`} onClick={() => setMode(null)}>Listo</button>
        </div>
      ) : (
        <div className="space-y-2">
          <button type="button" className={`${dark} w-full min-h-12`} onClick={() => setMode('dibujar')}>Dibujar sector</button>
          {drawn && (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={light} onClick={() => setMode('editar')}>Ajustar dibujos</button>
              <button type="button" className={light} onClick={() => setMode('borrar')}>Borrar dibujo</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
