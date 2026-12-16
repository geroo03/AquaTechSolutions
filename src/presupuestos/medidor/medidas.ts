// Área y perímetro geodésicos (turf): solo los usa el mapa, que se carga aparte.
import area from '@turf/area';
import length from '@turf/length';
import type { Polygon } from './calculo';
import { isValidPolygon } from './geo';

/** Área geodésica en m². */
export const polygonArea = (p: Polygon | null) => (isValidPolygon(p) ? area(p) : 0);

/** Perímetro geodésico en metros. */
export const polygonPerimeter = (p: Polygon | null) =>
  isValidPolygon(p) ? length({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: p.coordinates[0] } }, { units: 'meters' }) : 0;

