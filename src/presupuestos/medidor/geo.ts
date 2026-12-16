/**
 * Geometría, capas del mapa y buscador de direcciones del medidor. Sin React.
 * Ojo con el orden: Leaflet usa [lat, lng] y GeoJSON [lng, lat].
 */
import type { Polygon } from './calculo';

type LatLngLike = { lat: number; lng: number } | [number, number];
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const toPair = (p: LatLngLike): [number, number] | null => {
  if (Array.isArray(p)) return finite(p[0]) && finite(p[1]) ? [p[0], p[1]] : null;
  return p && finite(p.lat) && finite(p.lng) ? [p.lat, p.lng] : null;
};

/** Latlngs de Leaflet (anillo suelto o [[...]] de L.Polygon) → GeoJSON cerrado. null con menos de 3 vértices. */
export function latLngsToPolygon(latlngs: unknown): Polygon | null {
  if (!Array.isArray(latlngs)) return null;
  const ring = (Array.isArray(latlngs[0]) && !finite(latlngs[0][0]) ? latlngs[0] : latlngs) as LatLngLike[];
  const points: [number, number][] = [];
  for (const p of ring) {
    const pair = toPair(p);
    if (!pair) return null;
    const last = points.at(-1);
    if (!last || last[0] !== pair[0] || last[1] !== pair[1]) points.push(pair);
  }
  if (points.length > 1 && points[0][0] === points.at(-1)![0] && points[0][1] === points.at(-1)![1]) points.pop();
  if (points.length < 3) return null;
  const coords = points.map(([lat, lng]) => [lng, lat]);
  return { type: 'Polygon', coordinates: [[...coords, [...coords[0]]]] };
}

export function isValidPolygon(p: Polygon | null | undefined): p is Polygon {
  const ring = p?.type === 'Polygon' && Array.isArray(p.coordinates) ? p.coordinates[0] : null;
  if (!Array.isArray(ring) || ring.length < 4 || !ring.every(c => Array.isArray(c) && finite(c[0]) && finite(c[1]))) return false;
  return ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1];
}

export const polygonToLatLngs = (p: Polygon | null): [number, number][] =>
  isValidPolygon(p) ? p.coordinates[0].slice(0, -1).map(([lng, lat]) => [lat, lng]) : [];

// ---------- Capas ----------

export const MAX_ZOOM = 21;
export const CORDOBA = { lat: -31.4201, lng: -64.1888 };
const GRAN_CORDOBA = { west: -64.36, east: -64.02, south: -31.55, north: -31.23 };
export const inGranCordoba = (lat: number, lng: number) =>
  lat >= GRAN_CORDOBA.south && lat <= GRAN_CORDOBA.north && lng >= GRAN_CORDOBA.west && lng <= GRAN_CORDOBA.east;

export interface BaseLayer { id: 'foto' | 'calles'; name: string; url: string; maxNativeZoom: number; attribution: string }

export const BASE_LAYERS: BaseLayer[] = [
  {
    id: 'foto',
    name: 'Foto aérea',
    url: 'https://idecor-tiles.mapascordoba.gob.ar/geoserver/gwc/service/wmts?layer=idecor-tiles:Mosaico_CBAFeb2021&style=&tilematrixset=EPSG:900913&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix=EPSG:900913:{z}&TileCol={x}&TileRow={y}',
    maxNativeZoom: 20,
    attribution: 'Ortofoto 2021: <a href="https://www.idecor.gob.ar/" target="_blank" rel="noopener">IDECOR</a> – Gobierno de Córdoba (CC BY-SA 4.0)',
  },
  {
    id: 'calles',
    name: 'Calles',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    maxNativeZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  },
];

/** Parcelas de IDECOR encima de la foto: ayudan a encontrar el lote. */
export const PARCELS = {
  url: 'https://idecor-ws.mapascordoba.gob.ar/geoserver/idecor/parcelas/wms',
  layers: 'parcelas',
  minZoom: 15,
  opacity: 0.6,
  attribution: 'Parcelas: <a href="https://www.idecor.gob.ar/" target="_blank" rel="noopener">IDECOR</a>',
};

/** Orígenes que el mapa necesita (para la política de seguridad de la página). */
export const MAP_IMAGE_ORIGINS = ['https://idecor-tiles.mapascordoba.gob.ar', 'https://idecor-ws.mapascordoba.gob.ar', 'https://tile.openstreetmap.org'];
export const GEOCODER_ORIGIN = 'https://apis.datos.gob.ar';

// ---------- Buscador de direcciones ----------

export interface Place { lat: number; lng: number; label: string }

/**
 * Busca con Georef (API de direcciones del Estado, datos.gob.ar): ubica la altura sobre la cuadra.
 * Acepta "Caseros 1191" o "Caseros 1191, Villa Allende" (lo que va después de la coma filtra la localidad).
 * Primero los resultados del Gran Córdoba.
 */
export async function searchAddress(text: string, fetchImpl: typeof fetch = fetch): Promise<Place[]> {
  const [street, ...rest] = text.split(',').map(s => s.trim()).filter(Boolean);
  if (!street) return [];
  if (!/\d/.test(street)) throw new Error('Poné la calle con la altura, por ejemplo "Caseros 1191".');
  const params = new URLSearchParams({ direccion: street, provincia: 'Córdoba', max: '10' });
  let res: Response;
  try {
    res = await fetchImpl(`${GEOCODER_ORIGIN}/georef/api/direcciones?${params}`, { headers: { Accept: 'application/json' } });
  } catch {
    throw new Error('No se pudo buscar la dirección: revisá la conexión, o usá "Estoy en el techo" o mové el mapa a mano.');
  }
  if (!res.ok) throw new Error('El buscador no respondió. Probá de nuevo en un rato o mové el mapa a mano.');
  const data = await res.json() as { direcciones?: { nomenclatura?: string; ubicacion?: { lat?: number; lon?: number }; localidad_censal?: { nombre?: string }; departamento?: { nombre?: string } }[] };
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const hint = fold(rest.join(' '));
  const places = (data.direcciones ?? [])
    .filter(d => finite(d.ubicacion?.lat) && finite(d.ubicacion?.lon))
    .map(d => {
      const town = d.localidad_censal?.nombre || d.departamento?.nombre || '';
      const street = (d.nomenclatura ?? '').split(',')[0];
      return { lat: d.ubicacion!.lat!, lng: d.ubicacion!.lon!, label: [street, town].filter(Boolean).join(', '), town: fold(`${town} ${d.departamento?.nombre ?? ''}`) };
    });
  const matching = hint ? places.filter(p => hint.split(/\s+/).every(w => p.town.includes(w))) : places;
  const unique = new Map<string, Place>();
  for (const p of (matching.length ? matching : places).sort((a, b) => Number(inGranCordoba(b.lat, b.lng)) - Number(inGranCordoba(a.lat, a.lng)))) {
    if (!unique.has(p.label)) unique.set(p.label, { lat: p.lat, lng: p.lng, label: p.label });
  }
  return [...unique.values()].slice(0, 5);
}
