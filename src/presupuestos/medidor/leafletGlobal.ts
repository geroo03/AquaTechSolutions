// leaflet-geoman busca Leaflet en window.L: se importa antes que geoman para que use la misma instancia
// que react-leaflet.
import L from 'leaflet';

if (typeof window !== 'undefined') (window as unknown as { L: typeof L }).L = L;

export default L;
