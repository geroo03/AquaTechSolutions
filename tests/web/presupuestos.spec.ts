import { test, expect, type Page } from '@playwright/test';
import supabase from '../../src/presupuestos/supabase.json' with { type: 'json' };

// Supabase simulado: la prueba no toca la base real.
async function mockSupabase(page: Page, budgets: object[] = []) {
  const saved: unknown[] = [];
  const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'martin@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', exp })}.firma`;
  await page.route(`${supabase.url}/**`, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/auth/v1/token') {
      const body = request.postDataJSON();
      if (body.password !== 'clave-correcta') return route.fulfill({ status: 400, json: { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' } });
      return route.fulfill({ json: { access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'refresh', user } });
    }
    if (url.pathname.startsWith('/rest/v1/')) {
      if (request.method() === 'GET') return route.fulfill({ json: url.pathname.endsWith('/presupuestos') ? budgets.map(data => ({ data })) : [] });
      if (request.method() === 'POST') {
        saved.push(...[request.postDataJSON()].flat());
        return route.fulfill({ status: 201, json: [] });
      }
    }
    return route.fulfill({ json: {} });
  });
  return saved;
}

test.beforeEach(async ({ context }) => {
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:4173)/, route => route.fulfill({
    contentType: route.request().resourceType() === 'script' ? 'application/javascript' : 'text/html',
    body: '',
  }));
});

test('panel de presupuestos: pide login, calcula, guarda en la nube y genera el PDF', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && !message.text().includes('status of 400')) errors.push(message.text()); });
  const saved = await mockSupabase(page);
  await page.goto('/presupuestos/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute('content', new RegExp(`connect-src 'self' ${supabase.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ ;]`));

  // Sin login no se ve el panel
  await expect(page.getByRole('heading', { name: 'Ingresar' })).toBeVisible();
  await expect(page.getByLabel('Nombre y apellido')).toHaveCount(0);
  await page.getByLabel('Email').fill('martin@example.com');
  await page.getByLabel('Contraseña').fill('otra');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toHaveText('El mail o la contraseña no son correctos.');
  await page.getByLabel('Contraseña').fill('clave-correcta');
  await page.getByRole('button', { name: 'Entrar' }).click();

  await page.getByLabel('Nombre y apellido').fill('Cliente de Prueba');
  await page.getByLabel('Cantidad').first().fill('140');
  await page.getByRole('button', { name: 'Agregar trabajo' }).click();
  await page.getByLabel('Unidad').nth(1).selectOption('global');
  await page.getByLabel(/^Precio/).nth(1).fill('85.000');
  await page.getByLabel(/Descuento sobre la mano de obra/).fill('10');
  await expect(page.locator('[data-total]')).toHaveText('$1.336.500');
  // Materiales en su propia sección: el descuento no se les aplica
  const materials = page.locator('section[aria-labelledby="t-material"]');
  await materials.getByRole('button', { name: 'Agregar material' }).click();
  await materials.getByLabel('Descripción').fill('Pintura poliuretánica');
  await materials.getByLabel('Cantidad').fill('2');
  await materials.getByLabel(/^Precio/).fill('50000');
  await expect(page.locator('[data-subtotal="material"]')).toHaveText('$100.000');
  await expect(page.locator('[data-total]')).toHaveText('$1.436.500');

  // Lista propia de materiales: se edita y completa unidad y precio al elegirlo
  await materials.getByRole('button', { name: /Mis materiales/ }).click();
  const catalog = page.getByRole('dialog');
  await catalog.getByRole('button', { name: 'Nuevo material' }).click();
  await catalog.getByLabel('Material', { exact: true }).first().fill('Cinta de aluminio');
  await catalog.getByLabel('Se vende por').first().selectOption('otra');
  await catalog.getByLabel('Otra unidad').first().fill('cajas 2');
  await expect(catalog.getByLabel('Otra unidad').first()).toHaveValue('cajas '); // sin números: la cantidad va aparte
  await catalog.getByLabel(/^Precio/).first().fill('9500');
  // Con el tilde se suma al presupuesto con la cantidad puesta
  await catalog.getByLabel('Cantidad', { exact: true }).first().fill('2');
  await catalog.getByRole('button', { name: 'Agregar Cinta de aluminio al presupuesto' }).click();
  await catalog.getByRole('button', { name: 'Listo' }).click();
  await expect(materials.getByLabel('Descripción').last()).toHaveValue('Cinta de aluminio');
  await expect(materials.getByLabel('Otra unidad').last()).toHaveValue('cajas');
  await expect(materials.getByLabel(/^Precio/).last()).toHaveValue('9500');
  await expect(materials.getByLabel('Cantidad').last()).toHaveValue('2');
  await expect(page.locator('[data-total]')).toHaveText('$1.455.500');
  await expect.poll(() => JSON.stringify(saved)).toContain('Cinta de aluminio');

  // Precio de material opcional: sin precio queda "a cotizar" y no suma
  await expect(materials.getByLabel(/^Precio/).first()).toHaveAccessibleName(/\(opcional\)/);
  await materials.getByLabel(/^Precio/).last().fill('');
  await expect(page.locator('[data-total]')).toHaveText('$1.436.500');
  await materials.getByLabel(/^Precio/).first().fill('');
  await expect(page.locator('[data-subtotal="material"]')).toHaveText('A cotizar');
  await expect(page.locator('[data-total]')).toHaveText('$1.336.500');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByText('Guardado en la nube')).toBeVisible();
  expect(JSON.stringify(saved)).toContain('Cliente de Prueba');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /^(PDF|Descargar PDF)$/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Presupuesto-AquaTech-0001-Cliente-de-Prueba.pdf');
  const chunks: Buffer[] = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk as Buffer);
  expect(Buffer.concat(chunks).subarray(0, 5).toString()).toBe('%PDF-');
  expect(errors).toEqual([]);
});

test('historial: resumen del mes y seguimiento de presupuestos sin respuesta', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.install({ time: new Date('2026-11-20T12:00:00-03:00') });
  const line = (qty: string) => [{ id: 'l1', kind: 'mano', description: 'Impermeabilización con pintura', detail: '', qty, unit: 'm²', price: '10000' }];
  const base = { client: { name: '', phone: '', address: '' }, discount: '', work: '', warranty: '10 años', validityDays: '30', notes: '', updatedAt: 1 };
  const saved = await mockSupabase(page, [
    { ...base, id: 'b-enviado', number: 10, date: '2026-11-05', status: 'enviado', client: { name: 'Ana Gómez', phone: '351 612-3456', address: 'Cerro' }, lines: line('100') },
    { ...base, id: 'b-aceptado', number: 11, date: '2026-11-10', status: 'aceptado', sentAt: Date.parse('2026-11-10T12:00:00-03:00'), client: { name: 'Juan', phone: '', address: '' }, lines: line('50') },
    { ...base, id: 'b-borrador', number: 12, date: '2026-11-12', status: 'borrador', client: { name: 'Pedro', phone: '', address: '' }, lines: line('20') },
    { ...base, id: 'b-octubre', number: 9, date: '2026-10-20', status: 'aceptado', client: { name: 'Lía', phone: '', address: '' }, lines: line('30') },
  ]);
  await page.goto('/presupuestos/');
  await page.getByLabel('Email').fill('martin@example.com');
  await page.getByLabel('Contraseña').fill('clave-correcta');
  await page.getByRole('button', { name: 'Entrar' }).click();

  // El botón del historial avisa que hay un presupuesto para seguir
  await expect(page.locator('[data-followups]')).toContainText('1');
  await page.getByRole('button', { name: /Historial/ }).click();
  const history = page.getByRole('dialog', { name: 'Historial de presupuestos' });

  // Resumen de noviembre: 3 hechos (1 borrador), 2 enviados, 1 aceptado por $500.000, 50 %
  const summary = history.locator('[data-summary]');
  await expect(history.getByRole('heading', { name: /Resumen de noviembre 2026/ })).toBeVisible();
  await expect(summary).toContainText('Hechos3');
  await expect(summary).toContainText('1 en borrador');
  await expect(summary).toContainText('Enviados2');
  await expect(summary).toContainText('Aceptados1por $500.000');
  await expect(summary).toContainText('Aceptación50%');
  await history.getByRole('button', { name: 'Mes anterior' }).click();
  await expect(summary).toContainText('Aceptados1por $300.000');
  await history.getByRole('button', { name: 'Mes siguiente' }).click();
  await expect(history.getByRole('button', { name: 'Mes siguiente' })).toBeDisabled();

  // Arranca filtrado en los que necesitan seguimiento
  await expect(history.locator('li')).toHaveCount(1);
  await expect(history.locator('[data-waiting]')).toHaveText('Sin respuesta hace 15 días');
  const popup = context.waitForEvent('page');
  await history.getByRole('button', { name: 'Seguimiento' }).click();
  const chat = new URL((await popup).url());
  expect(chat.pathname).toBe('/5493516123456');
  expect(chat.searchParams.get('text')).toContain('Hola Ana, ¿cómo estás? Te escribo por el presupuesto N° 0010');
  expect(chat.searchParams.get('text')).toContain('$1.000.000');
  // Después del seguimiento, la cuenta vuelve a cero
  await expect(history.locator('[data-waiting]')).toHaveCount(0);
  await expect(page.locator('[data-followups]')).toHaveCount(0);
  await expect.poll(() => JSON.stringify(saved)).toContain('followedUpAt');
  expect(errors).toEqual([]);
});

test('medición del medidor de techos: el link arma un presupuesto nuevo con los sectores', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const saved = await mockSupabase(page);
  const medicion = {
    app: 'techoscan', v: 1,
    cliente: { nombre: 'Ana Pérez', telefono: '351 555-1234', direccion: 'Caseros 100, Córdoba' },
    trabajo: ['Sector 1 - Losa: membrana líquida'],
    lineas: [
      { tipo: 'mano', descripcion: 'Membrana líquida', detalle: 'Sector 1 - Losa', cantidad: 48.5, unidad: 'm²', precio: 10000 },
      { tipo: 'mano', descripcion: 'Membrana líquida', detalle: 'Sector 2 - Alero', cantidad: 6, unidad: 'm²', precio: null },
      { tipo: 'material', descripcion: 'Membrana 20 kg', cantidad: 3, unidad: 'u', precio: null },
    ],
    garantia: '5 años',
    notas: 'Plazo: 3 días.',
  };
  const encoded = Buffer.from(JSON.stringify(medicion)).toString('base64url');
  await page.goto(`/presupuestos/#medicion=${encoded}`);
  await page.getByLabel('Email').fill('martin@example.com');
  await page.getByLabel('Contraseña').fill('clave-correcta');
  await page.getByRole('button', { name: 'Entrar' }).click();

  await expect(page.getByText(/Se cargó la medición de Ana Pérez/)).toBeVisible();
  await expect(page.getByLabel('Nombre y apellido')).toHaveValue('Ana Pérez');
  const mano = page.locator('section[aria-labelledby="t-mano"]');
  await expect(mano.getByLabel('Cantidad')).toHaveCount(2);
  await expect(mano.getByLabel('Cantidad').first()).toHaveValue('48,5');
  await expect(page.locator('section[aria-labelledby="t-material"]').getByLabel('Descripción')).toHaveValue('Membrana 20 kg');
  await expect(page.locator('[data-total]')).toHaveText('$485.000');
  await expect.poll(() => JSON.stringify(saved)).toContain('Ana P');
  // La medición sale del link: recargar no la vuelve a importar
  expect(new URL(page.url()).hash).toBe('');
  expect(errors).toEqual([]);
});

test('medir techo (opcional): dibujo + sector a mano, se carga en la mano de obra y suma el plano al PDF', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const saved = await mockSupabase(page);
  // Buscador de direcciones simulado (Georef): dos localidades con la misma calle
  await page.route('https://apis.datos.gob.ar/**', route => route.fulfill({ json: { direcciones: [
    { nomenclatura: 'CASEROS 1191, Río Cuarto, Córdoba', ubicacion: { lat: -33.1228, lon: -64.3341 }, localidad_censal: { nombre: 'Río Cuarto' } },
    { nomenclatura: 'CASEROS 1191, Capital, Córdoba', ubicacion: { lat: -31.4134, lon: -64.2010 }, localidad_censal: { nombre: 'Córdoba' } },
  ] } }));
  await page.goto('/presupuestos/');
  await page.getByLabel('Email').fill('martin@example.com');
  await page.getByLabel('Contraseña').fill('clave-correcta');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByLabel('Nombre y apellido').fill('Cliente Techo');

  await page.getByRole('button', { name: /Medir techo/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Medir techo' });
  await dialog.getByLabel('Dirección de la obra').fill('Caseros 1191');
  await dialog.getByRole('button', { name: 'Buscar dirección' }).click();
  await dialog.getByRole('button', { name: 'CASEROS 1191, Córdoba' }).click();
  await expect(dialog.getByRole('status')).toContainText('Centrado en CASEROS 1191, Córdoba');

  // Dibujo: 4 esquinas y cerrar
  await dialog.getByRole('button', { name: 'Dibujar sector' }).click();
  const map = dialog.locator('[data-medidor-mapa]');
  const box = (await map.boundingBox())!;
  for (const [fx, fy] of [[0.35, 0.35], [0.65, 0.35], [0.65, 0.65], [0.35, 0.65]]) await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
  await dialog.getByRole('button', { name: 'Cerrar figura' }).click();
  await expect(dialog.locator('[data-sector="1"]')).toContainText('Dibujado en el mapa');

  // Sector a mano: 10 × 5 losa con parapeto en todo el borde (30 m × 0,3 m de babeta)
  await dialog.getByRole('button', { name: 'Largo × ancho' }).click();
  await dialog.getByRole('button', { name: 'Agregar sector a mano' }).click();
  const second = dialog.locator('[data-sector="2"]');
  await second.getByRole('textbox', { name: 'Largo', exact: true }).fill('10');
  await second.getByRole('textbox', { name: 'Ancho', exact: true }).fill('5');
  // (50 / cos 2° + 30 × 0,3) × 1,2 = 70,84 → 71 m²
  await expect(second).toContainText('= 71 m²');
  await dialog.getByRole('button', { name: /al presupuesto/ }).click();

  const mano = page.locator('section[aria-labelledby="t-mano"]');
  await expect(mano.getByLabel('Cantidad')).toHaveCount(2);
  await expect(mano.getByLabel('Cantidad').nth(1)).toHaveValue('71');
  await expect(mano.getByLabel(/^Detalle/).nth(1)).toHaveValue('Sector 2');
  await expect(page.locator('[data-plano]')).toBeVisible();
  await expect.poll(() => JSON.stringify(saved)).toContain('"measure"');

  // Sin medir sigue igual: un presupuesto nuevo no tiene plano
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /^(PDF|Descargar PDF)$/ }).click();
  const chunks: Buffer[] = [];
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk as Buffer);
  const pdf = Buffer.concat(chunks).toString('latin1');
  expect(pdf).toMatch(/\/Type \/Pages[^>]*\/Count 2/);
  expect(errors).toEqual([]);
});

test('app instalable: manifest, service worker y aviso para instalar', async ({ page, request }) => {
  const manifest = await (await request.get('/presupuestos/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ start_url: './', scope: './', display: 'standalone' });
  for (const icon of manifest.icons) expect((await request.get(`/presupuestos/${icon.src}`)).ok()).toBe(true);
  expect((await request.get('/presupuestos/sw.js')).ok()).toBe(true);

  await mockSupabase(page);
  await page.goto('/presupuestos/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', './manifest.webmanifest');
  await page.getByLabel('Email').fill('martin@example.com');
  await page.getByLabel('Contraseña').fill('clave-correcta');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByLabel('Nombre y apellido')).toBeVisible();
  await expect(page.locator('[data-instalar]')).toHaveCount(0);
  // Chrome avisa que se puede instalar: aparece el botón y abre el diálogo del sistema
  await page.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => { (window as unknown as { prompted: boolean }).prompted = true; },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    });
    window.dispatchEvent(event);
  });
  await page.locator('[data-instalar]').getByRole('button', { name: 'Instalar' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { prompted?: boolean }).prompted)).toBe(true);
  await expect(page.locator('[data-instalar]')).toHaveCount(0);
});

test('base caída: el login avisa que es el servidor y no la conexión', async ({ page }) => {
  // Supabase pausado: el host no responde (como pasó en dic/2026).
  await page.route(`${supabase.url}/**`, route => route.abort('namenotresolved'));
  await page.goto('/presupuestos/');
  await expect(page.getByRole('heading', { name: 'Ingresar' })).toBeVisible();
  await page.getByLabel('Email').fill('martin@example.com');
  await page.getByLabel('Contraseña').fill('clave-correcta');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toContainText('El servidor de presupuestos no responde (no es tu conexión)');
});

test('robots.txt excluye el panel y el sitemap no lo lista', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /presupuestos/');
  expect(robots).toContain('Disallow: /medidor/');
  expect(await (await request.get('/sitemap.xml')).text()).not.toContain('presupuestos');
});

// El medidor se suma a dist/medidor/ en el workflow (repo aparte). En local, solo si se compiló ahí.
test('medidor de techos en /medidor/: abre, navega y no toca el resto del sitio', async ({ page, request }) => {
  const res = await request.get('/medidor/');
  test.skip(!res.ok() || !(await res.text()).includes('Medidor'), 'dist/medidor no está compilado');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/medidor/');
  await expect(page).toHaveTitle(/Medidor/);
  await page.goto('/medidor/#/configuracion');
  await expect(page.getByRole('heading', { name: /Configuración/ }).first()).toBeVisible();
  await expect(page.locator('img[alt="AquaTech Solutions"]:visible').first()).toHaveJSProperty('complete', true);
  expect(await page.locator('img[alt="AquaTech Solutions"]:visible').first().evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  // El modo sin señal queda dentro de /medidor/
  const scope = await page.evaluate(async () => (await navigator.serviceWorker?.ready)?.scope ?? '');
  expect(new URL(scope).pathname).toBe('/medidor/');
  expect(errors).toEqual([]);
});
