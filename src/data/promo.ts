/**
 * Precios fijos de mano de obra (sección #precios, aviso en el hero y etiqueta en Servicios).
 * Fuente: mensaje de Martín a clientes, pasado por Sebastián el 27/11/2026. Reemplazan la promo de
 * $10.000/m² de octubre. Son para techos vírgenes y no incluyen materiales.
 * `items[0]` tiene que ser el más barato: el hero y Servicios lo muestran como "Desde".
 *
 * Si alguna vez vuelve una promo temporal: `endsAt` con fecha (hora de Córdoba) la hace desaparecer
 * sola (al compilar no se genera, el workflow recompila todos los días a las 00:05 de Argentina, y en
 * el navegador se vuelve a chequear la fecha). Con `endsAt: null` queda fija, como ahora.
 */
export const PROMO = {
  endsAt: null as string | null,
  /** Texto de vigencia; vacío mientras no haya fecha de fin */
  validUntilLabel: '',
  eyebrow: 'Precios de mano de obra',
  title: '¿Problemas de humedad o filtraciones?',
  subtitle: 'Precios claros por metro cuadrado, según el sistema que necesita tu techo.',
  priceLabel: 'Mano de obra por m²',
  badge: 'Techos vírgenes',
  /** `amount`: pesos por m², lo usan el cotizador y los datos estructurados para Google */
  items: [
    { name: 'Pintura', price: '$10.000', amount: 10000, unit: 'por m²' },
    { name: 'Pintura y geotextil', price: '$15.000', amount: 15000, unit: 'por m²' },
    { name: 'Membranas asfálticas', price: '$17.000', amount: 17000, unit: 'por m²' },
    { name: 'Membrana asfáltica con geotextil y pintura', price: '$20.000', amount: 20000, unit: 'por m²' },
  ],
  note: 'Precios de mano de obra para techos vírgenes (sin una impermeabilización anterior). Materiales no incluidos.',
  specialist: 'Martín Emiliano Nieto',
  specialistRole: 'Impermeabilización de techos, terrazas y balcones',
  whatsappText: 'Hola AquaTech, quiero pedir un presupuesto de mano de obra para mi techo',
  /** Tarjetas de "Servicios" que se destacan mientras la promo está activa (ids de SERVICES) */
  serviceIds: ['techos', 'terrazas'],
};

export const isPromoActive = (now: number) => PROMO.endsAt === null || now < Date.parse(PROMO.endsAt);
