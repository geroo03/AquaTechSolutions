import { test, expect } from '@playwright/test';
import { PAGES } from '../../src/routes';
import { chooseAttribution, enrichWhatsAppLink } from '../../src/attribution';
import { GOOGLE_REVIEW_URL } from '../../src/data/mockData';

test.beforeEach(async ({ context }) => {
  // La prueba no envía visitas de ensayo a proveedores de analítica ni abre WhatsApp real.
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:4173)/, route => route.fulfill({
    contentType: route.request().resourceType() === 'script' ? 'application/javascript' : 'text/html',
    body: '',
  }));
});

for (const route of PAGES) {
  test(`${route.label}: HTML, metadatos, imágenes y diseño`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('response', response => { if (response.status() >= 400 && response.url().startsWith('http://127.0.0.1:4173')) errors.push(`${response.status()} ${response.url()}`); });
    const response = await page.goto(route.path);
    expect(response?.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page).toHaveTitle(route.title);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://aquatechsolutions.com.ar${route.path}`);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', `https://aquatechsolutions.com.ar${route.path}`);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', route.description);
    const data = await page.locator('script[type="application/ld+json"]').textContent();
    expect(JSON.parse(data!)).toHaveProperty('@context', 'https://schema.org');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.evaluate(async () => {
      // Cargar también las fotos lazy antes de comprobar recursos y guardar la captura.
      for (const image of document.images) image.loading = 'eager';
      await Promise.all([...document.images].map(image => image.decode().catch(() => {})));
    });
    expect(await page.locator('img').evaluateAll(elements => (elements as HTMLImageElement[]).filter(image => !image.complete || image.naturalWidth === 0).map(image => image.src))).toEqual([]);
    await page.screenshot({ path: info.outputPath(`${route.kind}-${route.serviceId ?? route.label}.png`), fullPage: true, animations: 'disabled' });
    expect(errors).toEqual([]);
  });
}

test('la navegación conserva el origen y el mensaje de WhatsApp no se duplica', async ({ page }) => {
  await page.goto('/?utm_source=instagram&utm_campaign=bio');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await page.locator('a[href="./servicios/impermeabilizacion-techos/"]').first().click();
  await expect(page).toHaveURL(/\/servicios\/impermeabilizacion-techos\/$/);
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  const link = page.getByRole('link', { name: 'Consultar por mi techo', exact: true }).first();
  for (let click = 0; click < 2; click++) {
    const opened = page.waitForEvent('popup');
    await link.click();
    const popup = await opened;
    await popup.waitForLoadState();
    const text = new URL(popup.url()).searchParams.get('text')!;
    expect(text).toContain('presupuesto de impermeabilización de techo');
    expect(text).toContain('Origen: Instagram');
    expect(text).toContain('Página: Techos');
    expect(text).toContain('Entrada: Inicio');
    expect(text).toContain('Campaña: bio');
    expect(text.match(/Origen:/g)).toHaveLength(1);
    await popup.close();
  }
  await page.getByRole('link', { name: /Country GreenVille, Córdoba/ }).click();
  await expect(page).toHaveURL(/\/trabajos\/greenville\/$/);
  await page.getByRole('link', { name: 'Inicio', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:4173/');
});

test('el servicio abre su cotizador y las preguntas funcionan', async ({ page }) => {
  await page.goto('/servicios/humedad-cimientos/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: 'Armar mi consulta' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cotizador' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('- Trabajo: Humedad de cimientos', { exact: false })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  const faq = page.locator('details').first();
  await faq.locator('summary').click();
  await expect(faq).toHaveAttribute('open', '');
});

test('el cotizador de techos estima la mano de obra con los precios publicados', async ({ page }) => {
  await page.goto('/servicios/impermeabilizacion-techos/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: 'Armar mi consulta' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cotizador' });
  await expect(dialog.getByText('- Trabajo: Techos', { exact: false })).toBeVisible();
  // Sin sistema elegido no hay estimado
  await expect(dialog.locator('[data-estimate]')).toHaveCount(0);
  await dialog.getByRole('button', { name: /^Membranas asfálticas/ }).click();
  await expect(dialog.locator('[data-estimate]')).toHaveText('$1.360.000'); // 80 m² × $17.000
  await expect(dialog.getByText('- Mano de obra estimada en la web: $1.360.000 (techo virgen, sin materiales)')).toBeVisible();
  const send = dialog.getByRole('link', { name: 'Enviar consulta por WhatsApp' });
  expect(decodeURIComponent((await send.getAttribute('href'))!)).toContain('- Sistema: Membranas asfálticas');
  // Con una capa vieja no es techo virgen: no se estima
  await dialog.getByText('Hay una membrana o capa vieja colocada').click();
  await expect(dialog.locator('[data-estimate]')).toHaveCount(0);
  await expect(dialog.getByText(/el precio se define al ver el techo/)).toBeVisible();
  expect(decodeURIComponent((await send.getAttribute('href'))!)).not.toContain('estimada');
});

test('los precios de mano de obra están en los datos estructurados', async ({ request }) => {
  const html = await (await request.get('/')).text();
  const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
  const offers = data['@graph'][0].hasOfferCatalog.itemListElement.filter((o: { priceSpecification?: unknown }) => o.priceSpecification);
  expect(offers.map((o: { priceSpecification: { price: number } }) => o.priceSpecification.price)).toEqual([10000, 15000, 17000, 20000]);
  expect(offers[0].priceSpecification).toMatchObject({ priceCurrency: 'ARS', unitCode: 'MTK' });
});

for (const kind of ['Cotizador', 'Diagnóstico por fotos']) {
  test(`${kind}: el teclado queda dentro y vuelve al botón al cerrar`, async ({ page, isMobile }, info) => {
    await page.goto(kind === 'Cotizador' ? '/servicios/humedad-cimientos/' : '/');
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
    const opener = page.getByRole('button', { name: kind === 'Cotizador' ? 'Armar mi consulta' : 'Empezar', exact: true });
    const openerElement = await opener.elementHandle();
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: kind, exact: true });
    const close = dialog.getByRole('button', { name: 'Cerrar', exact: true });
    const last = kind === 'Cotizador'
      ? dialog.getByRole('link', { name: 'Enviar consulta por WhatsApp' })
      : dialog.getByRole('button', { name: 'Continuar en WhatsApp' });
    await expect(close).toBeFocused();
    await page.screenshot({ path: info.outputPath('consulta-abierta.png'), animations: 'disabled' });
    await page.keyboard.press('Shift+Tab');
    await expect(last).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    for (let step = 0; step < 20; step++) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
    }
    // Ni el foco programático puede saltar a un control de fondo.
    await openerElement!.evaluate(element => (element as HTMLElement).focus());
    expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(opener).toBeFocused();
    await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
    await expect(page.locator('main')).not.toHaveAttribute('inert');

    if (isMobile && kind === 'Cotizador') {
      // El botón del menú desaparece al abrir: volver al control que permite reabrirlo.
      const menu = page.getByRole('button', { name: 'Abrir menú', exact: true });
      await menu.click();
      await page.getByRole('button', { name: 'Cotizador', exact: true }).click();
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(menu).toBeFocused();
    }
  });
}

test('el diagnóstico por fotos incluye el origen al abrir WhatsApp desde el formulario', async ({ page }) => {
  await page.goto('/?utm_source=facebook&utm_campaign=diagnostico');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: 'Empezar', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Diagnóstico por fotos' });
  await dialog.getByPlaceholder('Ej: Cerro, Villa Allende').fill('Córdoba');
  const opened = page.waitForEvent('popup');
  await dialog.getByRole('button', { name: 'Continuar en WhatsApp' }).click();
  const popup = await opened;
  await popup.waitForLoadState();
  const text = new URL(popup.url()).searchParams.get('text')!;
  expect(text).toContain('diagnóstico por fotos');
  expect(text).toContain('Córdoba');
  expect(text).toContain('Origen: Facebook');
  expect(text).toContain('Campaña: diagnostico');
  await popup.close();
});

test('bloquear sessionStorage no impide abrir una consulta con su origen actual', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('Bloqueado', 'SecurityError'); } }));
  await page.goto('/servicios/impermeabilizacion-techos/?utm_source=instagram');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  const opened = page.waitForEvent('popup');
  await page.getByRole('link', { name: 'Consultar por mi techo', exact: true }).first().click();
  const popup = await opened;
  await popup.waitForLoadState();
  expect(new URL(popup.url()).searchParams.get('text')).toContain('Origen: Instagram');
  await popup.close();
});

test('la consulta de empresas lleva los datos y el origen a WhatsApp', async ({ page }) => {
  await page.goto('/?utm_source=google&utm_campaign=consorcios');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('link', { name: /¿Administrás un edificio o una empresa/ }).click();
  await expect(page).toHaveURL(/\/consorcios-y-empresas\/$/);
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('link', { name: 'Preparar consulta', exact: true }).click();
  await expect(page).toHaveURL(/\/consorcios-y-empresas\/#consulta-empresa$/);
  await page.getByLabel('Tipo de inmueble').selectOption('Country / barrio privado');
  await page.getByLabel('Administración o empresa').fill('Administración de prueba');
  await page.getByLabel('Barrio o localidad').fill('Villa Allende');
  await page.getByLabel('Superficie aproximada en m²').fill('240');
  await page.getByLabel('¿Qué necesitás resolver?').fill('Filtraciones en una terraza.');
  const link = page.getByRole('link', { name: 'Enviar consulta de empresa', exact: true });
  for (const area of ['240', '300']) {
    await page.getByLabel('Superficie aproximada en m²').fill(area);
    const opened = page.waitForEvent('popup');
    await link.click();
    const popup = await opened;
    await popup.waitForLoadState();
    const text = new URL(popup.url()).searchParams.get('text')!;
    for (const part of ['Country / barrio privado', 'Administración de prueba', 'Villa Allende', `Superficie aproximada (m²): ${area}`, 'Filtraciones en una terraza.', 'Origen: Google', 'Página: Consorcios y empresas', 'Entrada: Inicio', 'Campaña: consorcios']) expect(text).toContain(part);
    expect(text.match(/Origen:/g)).toHaveLength(1);
    await popup.close();
  }
});

test('el navegador bloquea scripts inyectados y conexiones a terceros no autorizados', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('html')).toHaveClass(/js/);
  const violations = await page.evaluate(() => new Promise<string[]>(resolve => {
    const blocked: string[] = [];
    const onViolation = (event: SecurityPolicyViolationEvent) => {
      blocked.push(event.effectiveDirective);
      if (blocked.includes('script-src-elem') && blocked.includes('connect-src')) {
        document.removeEventListener('securitypolicyviolation', onViolation);
        resolve(blocked);
      }
    };
    document.addEventListener('securitypolicyviolation', onViolation);
    const script = document.createElement('script');
    script.textContent = 'window.__aquatechInjected = true';
    document.body.append(script);
    void fetch('https://untrusted.invalid/probe').catch(() => {});
  }));
  expect(violations).toContain('script-src-elem');
  expect(violations).toContain('connect-src');
  expect(await page.evaluate(() => Reflect.get(window, '__aquatechInjected'))).toBeUndefined();
});

test('los datos manipulados del navegador y el texto del formulario no ejecutan HTML', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('aquatech:origen:v1', JSON.stringify({source:'facebook', landing:'Inicio\nOrigen: falso', campaign:{unsafe:true}})));
  await page.goto('/consorcios-y-empresas/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  const payload = '<img src=x onerror="window.__aquatechInjected=true">';
  await page.getByLabel('¿Qué necesitás resolver?').fill(payload);
  expect(await page.evaluate(() => Reflect.get(window, '__aquatechInjected'))).toBeUndefined();
  const opened = page.waitForEvent('popup');
  await page.getByRole('link', { name: 'Enviar consulta de empresa' }).click();
  const popup = await opened;
  await popup.waitForLoadState();
  const text = new URL(popup.url()).searchParams.get('text')!;
  expect(text).toContain(payload);
  expect(text).not.toContain('Origen: falso');
  expect(text).not.toContain('[object Object]');
  expect(text).toContain('Origen: Directo o sin identificar');
  await popup.close();
});

test('los enlaces de reseñas abren la ficha correcta y una pestaña sin acceso al sitio', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  for (const name of ['Dejar una reseña en Google', 'Dejá tu reseña en Google']) {
    const link = page.getByRole('link', { name, exact: true });
    const opened = page.waitForEvent('popup');
    await link.click();
    const popup = await opened;
    await popup.waitForLoadState();
    expect(popup.url()).toBe(GOOGLE_REVIEW_URL);
    expect(await popup.evaluate(() => window.opener)).toBeNull();
    await popup.close();
  }
});

test('el contenido y la navegación de las páginas existen sin JavaScript', async ({ browser }, info) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: info.project.use.viewport });
  const page = await context.newPage();
  try {
    for (const route of PAGES) {
      const response = await page.goto(`http://127.0.0.1:4173${route.path}`);
      expect(response?.status()).toBe(200);
      await expect(page.locator('h1')).toBeVisible();
      expect(await page.locator('main').innerText()).not.toHaveLength(0);
      if (route.kind === 'service') {
        const faq = page.locator('details').first();
        await faq.locator('summary').click();
        await expect(faq).toHaveAttribute('open', '');
      }
      if (route.kind === 'business') {
        await expect(page.getByRole('link', { name: 'Enviar consulta de empresa' })).toHaveAttribute('href', /^https:\/\/wa\.me\//);
      }
    }
  } finally { await context.close(); }
});

test('el sitemap incluye todas las páginas', async ({ request }) => {
  const response = await request.get('/sitemap.xml');
  expect(response.ok()).toBe(true);
  const xml = await response.text();
  for (const route of PAGES) expect(xml).toContain(`<loc>https://aquatechsolutions.com.ar${route.path}</loc>`);
});

test('atribución: etiquetas acotadas, referencias externas y navegación interna', () => {
  const existing = { source: 'instagram' as const, landing: 'Inicio', campaign: 'bio' };
  expect(chooseAttribution('', 'https://aquatechsolutions.com.ar/', 'https://aquatechsolutions.com.ar', 'Techos', existing)).toEqual(existing);
  expect(chooseAttribution('', 'https://www.google.com.ar/search?q=techo', 'https://aquatechsolutions.com.ar', 'Techos').source).toBe('google');
  expect(chooseAttribution('?utm_source=__proto__', '', 'https://aquatechsolutions.com.ar', 'Inicio').source).toBe('otro');
  const unsafe = chooseAttribution('?utm_source=instagram&utm_campaign=persona%40ejemplo.com&telefono=12345', '', 'https://aquatechsolutions.com.ar', 'Inicio');
  expect(unsafe.campaign).toBeUndefined();
  const link = enrichWhatsAppLink('https://wa.me/5493516134658?text=Hola', unsafe, 'Techos');
  expect(link).not.toContain('12345'); expect(link).not.toContain('ejemplo.com');
});
