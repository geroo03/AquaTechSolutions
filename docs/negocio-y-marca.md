# Negocio y marca

Fuentes: "Datos para la web de AquaTech" (15/10/2026) y respuestas de Martín (16/10/2026). Todo lo de las tablas está confirmado por el dueño o por Sebastián. **No agregar a la web nada que no esté acá.**

## Datos confirmados

| Dato | Valor |
| --- | --- |
| Nombre | AquaTech Solutions |
| Dueño | Martín Emiliano Nieto |
| Lema | "Impermeabilizaciones que perduran" |
| Desde | 2008 |
| WhatsApp | +54 9 351 613-4658 → `https://wa.me/5493516134658` |
| Email | aquatech.cba@gmail.com |
| Instagram | https://www.instagram.com/aqua.tech.solutions/ |
| Facebook | https://www.facebook.com/p/Aquatech-Solutions-61563827794730/ |
| Dirección | **No se publica** (21/10/2026, contrato del Plan de Mantenimiento): es la casa de Martín y trabaja a domicilio. En la web solo va "Córdoba, Argentina". Tampoco se publican CUIT, CBU ni el contrato en PDF. |
| Google Maps | https://share.google/DewBH416dEBKgWxEs — enlace de la ficha de AquaTech proporcionado por Sebastián el 17/10/2026. |
| Servicios | Techos (membrana asfáltica + geotextil + poliuretano), terrazas y balcones, humedad de cimientos, filtraciones, tanques y piletas, mantenimiento preventivo. Secundario: pintura interior y exterior. |
| Metros trabajados | Más de 15.000 m² (actualizado por Sebastián el 16/10/2026; antes figuraba 5.000 m²) |
| Zonas | Toda la provincia de Córdoba y las provincias limítrofes (Catamarca, Santiago del Estero, Santa Fe, Buenos Aires, La Pampa, San Luis, La Rioja) |
| Horario | Todos los días de 8 a 20 h. En barrios privados trabaja de lunes a viernes |
| Cuotas | Sí, con la financiación de Mercado Pago (con el interés que aplique MP según el plan que elija el cliente) |
| Presupuesto | **Sin cargo**, en menos de 24 h. Responde las consultas en unos 20 minutos |
| Visita para medir | Puede tener costo de viáticos según la distancia |
| Garantía | Se entrega **por escrito, en papel y en formato digital** |
| Facturación | Monotributista. Puede hacer factura; el precio de la mano de obra varía según el tipo. En la web va así, sin decir A/B/C (Martín lo aprobó) |
| Seguro | Tiene seguro y cumple los requisitos de higiene y seguridad según normas IRAM |
| Obras que se pueden nombrar | Hospital Italiano, Colegio de Abogados de Jesús María, countries GreenVille, Campo de Vuelo, La Cascada y Los Cerezos |
| Estadísticas | Martín ya tiene acceso a Cloudflare Web Analytics |
| Fotos propias | 16/10/2026: mandó 3 fotos reales de obra (techo con las sierras de fondo, aplicación en el borde y recorrida). Se usan en el hero, la sección "En obra" y la imagen para compartir |
| Dominio | **aquatechsolutions.com.ar**, registrado en NIC Argentina a nombre de Martín el 15/10/2026. **Vence el 15/10/2027**: renovar todos los años en nic.ar (costó $8.500) |
| Enlace de reseñas | https://search.google.com/local/writereview?placeid=ChIJlwm6fwCZMpQRHXTIHXhFyO8 — Place ID comprobado contra la ficha pública el 17/10/2026; ver docs/resenas-google.md. |
| Obra real con detalle | Country GreenVille (zona sur de Córdoba Capital): membrana asfáltica con geotextil de 4 mm y pintura poliuretánica (posteo de Instagram del 20/09/2026). Ya se puede nombrar. |

**Garantía, por sistema (no por servicio):**

| Sistema | Garantía |
| --- | --- |
| Membrana con geotextil | 10 años |
| Membrana con aluminio | 5 años |
| Pintura | 2 años |
| Tratamientos y productos específicos | 15, 20 o 25 años |

Para lo que no encaja en un sistema (tanques, piletas, cimientos): "garantía según el sistema, consultá".

## Precios de mano de obra

**Precios fijos desde el 27/11/2026** (mensaje de Martín a clientes, pasado por Sebastián), para **techos vírgenes**, solo mano de obra:

| Sistema | Precio por m² |
| --- | --- |
| Pintura | $10.000 |
| Pintura y geotextil | $15.000 |
| Membranas asfálticas | $17.000 |
| Membrana asfáltica con geotextil y pintura | $20.000 |

Están en `src/data/promo.ts` (sección `#precios`, aviso en el hero y etiqueta "Desde" en Servicios) y como trabajos con precio en el panel (`PRESETS` de `src/presupuestos/model.ts`). Para techos que no son vírgenes no hay precio publicado: se presupuesta.

Antes (octubre 2026) hubo una promo de mano de obra a $10.000 por m² para todos los sistemas (flyer de Martín, `Desktop/marketing.aquatech/Extras/aquatech-flyer-web.html`), que el 16/10 quedó sin fecha de fin hasta tener estos precios.

## Decisiones tomadas en la web (actualizadas al 17/10/2026)

- **Testimonios**: se muestra solo la reseña de Alejandra Guzmán en Muovi ("Hace más de 10 años me hicieron la impermeabilización del techo. Hasta ahora no tengo filtraciones."), que **dio el ok el 16/10/2026**. Va firmada "Alejandra G.". No usar las reseñas de Muovi escritas por el propio Martín. Sumar reseñas de Google con fuente y autorización cuando estén disponibles; la ficha ya fue enlazada.
- **Cotizador sin precios**: pide tipo de trabajo, m², estado y barrio, y arma el mensaje de WhatsApp. Si Martín quiere mostrar precios, que pase un rango por sistema.
- **Preguntas frecuentes**: solo las confirmadas (cómo pedir presupuesto, garantía por sistema, desde cuándo trabaja y zona). Se sacaron las de Factura A/B, ART, cuotas y certificado con número.
- **Sin afirmaciones no confirmadas**: se sacaron las marcas de materiales, el certificado modelo y "visita sin cargo". El 16/10 se volvieron a poner, ya confirmados: presupuesto sin cargo, respuesta en unos 20 min, presupuesto en menos de 24 h, garantía por escrito y horario.
- **Fotos**: el hero, "En obra", las tarjetas de Trabajos y la imagen para compartir usan fotos reales. Las imágenes de IA fueron retiradas el 16/10/2026. El comparador espera fotos originales del antes y después.
- **Analítica**: recomendada Cloudflare Web Analytics (gratis, sin cookies). No cuenta clics por botón, así que cada mensaje de WhatsApp de la web es distinto según el botón y termina en "(Enviado desde la web)".
- **Imagen para compartir**: foto real de obra con la marca (`public/og-image.png`).

## Relevamiento de redes (16/10/2026)

Se revisaron las 42 publicaciones de Instagram y las 83 de Facebook. Las obras con nombre y link están en `WORKS` (`src/data/mockData.ts`).

**Contradicciones con lo confirmado. Preguntarle a Martín cuál vale:**
- **Garantía de la membrana con aluminio**: Martín dijo 5 años, pero dos posteos de 2024 dicen **10 años**.
- **Garantía de la membrana con geotextil**: Martín dijo 10 años, pero cinco posteos de 2024–2025 dicen **15 años**, sin aclarar la condición.
- Otros posteos dicen "garantía de por vida" (pileta) y "hasta 25 años, únicos en el país". En la web no se usan.
- **Desde 2008**: no figura en las redes, y la sección Empleo de Facebook decía **2015** (se corrigió el 15/10/2026). Confirmar el año.
- **Visita**: un comentario de Martín en Facebook dice "visita sin costo", pero el 16/10 dijo que la visita puede cobrar viáticos. En la web va lo de los viáticos.

**Contenido útil para sumar más adelante:** la pileta en 4 pasos (con antes y después), el "cómo impermeabilizar tu techo en 5 pasos", la prueba hidráulica de 72 h con 30.000 litros y la obra en el centro de distribución Mapei (pedir permiso para nombrarlo).

## Falta pedirle a Martín

- [ ] **Fotos originales de antes y después** (las mejores: Campo de Vuelo, La Cascada y las losas con agua estancada), mandadas como documento. Con eso se suman fotos a las tarjetas de Trabajos y se puede volver a poner el comparador.
- [ ] Confirmar que **las personas que aparecen en las fotos de obra** están de acuerdo con salir en la web.
- [ ] **Otros medios de pago** además de Mercado Pago (efectivo, transferencia), si quiere mostrarlos.
- [x] **Precios** de mano de obra por sistema (techos vírgenes), cargados el 27/11/2026.
- [x] **Dominio conectado**: https://aquatechsolutions.com.ar/, con HTTPS público verificado el 17/10/2026 (estado en CLAUDE.md).
- [x] **Ficha de Google enlazada**: Sebastián compartió el enlace el 17/10/2026.
- [x] **Enlace directo de reseñas generado y publicado** (17/10/2026).
- [ ] Confirmar la gestión de la ficha y actualizar su web y horario. No se incorporaron puntuaciones ni testimonios de Google sin verificar.

## Marca

- Logo: `public/logo-aquatech.png` — disco plateado con la "Λ" negra, **AQUATECH** en negrita, **SOLUTIONS** espaciado, una línea fina y "IMPERMEABILIZACIONES QUE PERDURAN".
- Versión vectorial en `src/components/Brand.tsx` (`Logo`, `LogoMark`).
- Paleta: negro tinta #0b0b0c, grafito #3a3a3f, gris #6e6e75, plata #c9c9cd y blanco.
- Tipografías: Montserrat (títulos) e Inter (texto).
