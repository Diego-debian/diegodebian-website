import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const base = 'http://127.0.0.1:4321';
const out = fileURLToPath(new URL('./', import.meta.url));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [];
const record = (name, value) => console.log(`${name}: ${JSON.stringify(value)}`);

try {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 });
  desktop.on('pageerror', (error) => errors.push(error.message));
  await desktop.goto(base, { waitUntil: 'networkidle' });
  await desktop.screenshot({ path: join(out, 'inicio-escritorio.png') });
  const homeLogo = await desktop.locator('header a.brand').getAttribute('href');
  const homeCards = await desktop.locator('.car:not(.counter) .car-track li').evaluateAll((items) => items.map((item) => {
    const box = item.getBoundingClientRect();
    const img = item.querySelector('img')?.getBoundingClientRect();
    return { left: Math.round(box.left), right: Math.round(box.right), width: Math.round(box.width), imageHeight: Math.round(img?.height ?? 0) };
  }));
  record('inicio', { url: desktop.url(), logo: homeLogo, carouselCards: homeCards, toolbarElements: await desktop.locator('astro-dev-toolbar').count() });

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
  mobile.on('pageerror', (error) => errors.push(error.message));
  await mobile.goto(`${base}/servicios/`, { waitUntil: 'networkidle' });
  await mobile.screenshot({ path: join(out, 'servicios-movil.png') });
  const fit = await mobile.evaluate(() => ({ viewport: innerHeight, document: document.documentElement.scrollHeight, body: document.body.scrollHeight, width: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, scrollX, overflows: [...document.querySelectorAll('body *')].map((element) => ({ tag: element.tagName, className: typeof element.className === 'string' ? element.className : '', left: Math.round(element.getBoundingClientRect().left), right: Math.round(element.getBoundingClientRect().right), width: Math.round(element.getBoundingClientRect().width) })).filter((element) => element.right > document.documentElement.clientWidth + 1).slice(0, 8) }));
  await mobile.waitForTimeout(6200);
  const autoCounter = await mobile.locator('[data-service-counter]').innerText();
  await mobile.locator('[data-service-next]').click();
  const nextCounter = await mobile.locator('[data-service-counter]').innerText();
  await mobile.waitForTimeout(7000);
  const pauseCounter = await mobile.locator('[data-service-counter]').innerText();
  await mobile.emulateMedia({ reducedMotion: 'reduce' });
  await mobile.waitForTimeout(7000);
  const reducedMotionCounter = await mobile.locator('[data-service-counter]').innerText();
  const serviceLogo = await mobile.locator('header a.brand').getAttribute('href');
  record('servicios-movil', { url: mobile.url(), logo: serviceLogo, fit, counterAfterAutomaticRotation: autoCounter, counterAfterNext: nextCounter, counterAfterPauseWindow: pauseCounter, counterWithReducedMotion: reducedMotionCounter, imageCount: await mobile.locator('[data-service-track] img').count(), footerVisible: await mobile.locator('footer').isVisible() });

  const appRoutes = [
    { name: 'figure', path: '/herramientas/figure-studio/editor/index.html', landing: '/herramientas/figure-studio/', cta: '.actions a.btn-primary', logo: '.brand', home: '.home-tool', new: '#headerNewProject' },
    { name: 'keychain', path: '/herramientas/keychain-studio/editor/index.html', landing: '/herramientas/keychain-studio/', cta: '.keychain-primary', logo: '.dd-brand .dd-home', home: '.dd-tool-home', new: '#btn-new-project' },
    { name: 'christmas', path: '/herramientas/christmas-studio/editor/index.html', landing: '/herramientas/christmas-studio/', cta: '.actions a.btn-primary', logo: '.brand', home: '.tool-home', new: '#new-project' },
  ];
  for (const app of appRoutes) {
    const presentation = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    await presentation.goto(`${base}${app.landing}`, { waitUntil: 'networkidle' });
    const editorHref = await presentation.locator(app.cta).first().getAttribute('href');
    await presentation.goto(new URL(editorHref, base).href, { waitUntil: 'networkidle' });
    const editorLinkUrl = presentation.url();
    await presentation.close();
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
    page.on('pageerror', (error) => errors.push(`${app.name}: ${error.message}`));
    await page.goto(`${base}${app.path}`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: join(out, `encabezado-${app.name}.png`), fullPage: false });
    const result = {
      logo: await page.locator(app.logo).getAttribute('href'),
      toolHome: await page.locator(app.home).getAttribute('href'),
      editorLinkUrl,
      newProjectVisible: await page.locator(app.new).isVisible(),
      viewport: await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth })),
    };
    if (app.name === 'figure') {
      await page.waitForFunction(() => Boolean(window.FigureStudio));
      await page.locator(app.logo).click();
      result.logoClickUrl = page.url();
      await page.goto(`${base}${app.path}`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(window.FigureStudio));
      await page.evaluate(() => { window.FigureStudio.state.dirty = true; });
      result.unsavedGuardTriggered = await page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; });
      await page.evaluate(() => { window.FigureStudio.state.dirty = true; });
      result.urlDuringGuardCheck = page.url();
      await page.locator(app.new).click();
      result.newProjectConfirmationVisible = await page.locator('#modal[open]').count() === 1;
      if (result.newProjectConfirmationVisible) await page.locator('#modalActions button').first().click();
      await page.locator(app.home).click();
      result.toolHomeClickUrl = page.url();
    } else if (app.name === 'keychain') {
      await page.locator(app.new).click();
      result.resetActionAvailable = await page.locator('#dlg-project[open] #btn-reset').count() === 1;
      await page.locator('#dlg-project [data-close]').click();
      await page.locator(app.home).click();
      result.toolHomeClickUrl = page.url();
      await page.goto(`${base}${app.path}`, { waitUntil: 'networkidle' });
      await page.locator(app.logo).click();
      result.logoClickUrl = page.url();
    } else {
      const firstTemplate = page.locator('#featured-grid button').first();
      if (await firstTemplate.count()) {
        await firstTemplate.click();
        await page.locator(app.new).click();
        result.newProjectReturnsToCatalog = await page.locator('#catalog-page').isVisible();
      }
      await page.locator(app.logo).click();
      result.logoClickUrl = page.url();
    }
    record(`app-${app.name}`, result);
    await page.close();
  }
  record('pageErrors', errors);
} finally {
  await browser.close();
}
