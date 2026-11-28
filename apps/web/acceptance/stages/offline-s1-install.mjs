// Static migration of the Phase 06 callback; no eval/MCP required.
export default async (initial, harness) => {
  // Offline acceptance, stage 1: first installation from a clean profile, online.
  // Needs: production preview on :4173 (preview.ps1), build e2e-1.
  // Leaves the browser context open (without closing it) for stage 2.
  //
  // Checks 1 and 2 of the Phase 06 plan, and the offline status UI in both
  // languages. The page never opens the scanner or downloads a PDF here, so the
  // first use of those happens offline in stage 2.
  const APP = harness.origin;
  const OUT = harness.output;
  const log = [];
  const check = (id, label, ok, detail = '') => { harness.check('offline-s1-install', id, label, ok, detail); log.push(`${ok ? 'PASS' : 'FAIL'} ${label}`); };
  const browser = initial.context().browser();
  for (const c of browser.contexts()) if (c !== initial.context()) await c.close();
  // A new, isolated context is a clean profile: no storage, no worker, no cache for the origin.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US', acceptDownloads: true });
  const page = await ctx.newPage();
  const origins = new Set();
  ctx.on('request', (r) => origins.add(new URL(r.url()).origin));
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
  const until = async (fn, ok, tries = 200) => {
    for (let i = 0; i < tries; i++) {
      const v = await fn();
      if (ok(v)) return v;
      await new Promise((r) => setTimeout(r, 100));
    }
    return fn();
  };
  const chip = () => page.evaluate(() => document.querySelector('[data-testid=offline-chip]')?.getAttribute('data-state') ?? null);
  try {
    const before = await (async () => {
      const probe = await ctx.newPage();
      await probe.goto(`${APP}/manifest.webmanifest`);
      const r = await probe.evaluate(async () => ({ regs: (await navigator.serviceWorker.getRegistrations()).length, caches: (await caches.keys()).length, ls: localStorage.length }));
      await probe.close();
      return r;
    })();
    check("S1.C01", 'clean profile: no worker, no cache, no stored data before the first visit', before.regs === 0 && before.caches === 0 && before.ls === 0, JSON.stringify(before));

    const started = Date.now();
    await page.goto(`${APP}/workspaces`);
    const first = await chip();
    const ready = await until(chip, (v) => v === 'ready');
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    check("S1.C02", '1. first visit: the offline status reaches "ready"', ready === 'ready', `${seconds}s, first seen: ${first}`);
    check("S1.C03", 'the page is controlled by the worker (first install claims the page)', (await page.evaluate(() => navigator.serviceWorker.controller !== null)) === true);
    check("S1.C04", 'chip text (English)', (await page.locator('[data-testid=offline-chip]').first().textContent()).includes('Ready to work offline'));

    // 2. The offline files are really in Cache Storage: the cache equals the worker's own list.
    const cacheCheck = await page.evaluate(async () => {
      const manifest = [...(await (await fetch('/sw.js', { cache: 'no-store' })).text()).matchAll(/"url":"([^"]+)"/g)].map((m) => m[1].replace(/^\//, ''));
      const expected = new Set(manifest);
      const names = await caches.keys();
      const name = names.find((n) => n.includes('precache'));
      const cache = name ? await caches.open(name) : null;
      const stored = new Set(cache ? (await cache.keys()).map((r) => new URL(r.url).pathname.replace(/^\//, '')) : []);
      return { names, expected: [...expected].sort(), stored: [...stored].sort(), missing: [...expected].filter((u) => !stored.has(u)), extra: [...stored].filter((u) => !expected.has(u)) };
    });
    check("S1.C05", '2. every file in the worker list is in the precache cache, and nothing else', cacheCheck.missing.length === 0 && cacheCheck.extra.length === 0 && cacheCheck.expected.length > 15, `expected ${cacheCheck.expected.length}, stored ${cacheCheck.stored.length}, missing [${cacheCheck.missing}], extra [${cacheCheck.extra}]`);
    check("S1.C06", 'the lazy chunks (PDF, image processing, scanner page) are stored', ['pdf-', 'src-', 'ScannerPage-'].every((p) => cacheCheck.stored.some((u) => u.startsWith(`assets/${p}`))), cacheCheck.stored.filter((u) => /pdf-|src-|ScannerPage-/.test(u)).join(', '));
    check("S1.C07", 'only one cache holds the app files', cacheCheck.names.length === 1, cacheCheck.names.join(', '));
    const loaded = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => new URL(e.name).pathname).filter((p) => /\/(pdf-|ScannerPage-|src-)/.test(p)));
    check("S1.C08", 'this page never loaded the PDF, scanner, or image-processing chunks (they are stored, not used yet)', loaded.length === 0, loaded.join(', '));

    // Manifest and icons.
    const manifest = await page.evaluate(async () => {
      const link = document.querySelector('link[rel=manifest]')?.getAttribute('href');
      const response = await fetch(link ?? '/manifest.webmanifest');
      const json = await response.json();
      const icons = [];
      for (const icon of json.icons) {
        const r = await fetch(icon.src);
        icons.push({ src: icon.src, status: r.status, type: r.headers.get('content-type') });
      }
      return { link, status: response.status, json, icons, themeColors: [...document.querySelectorAll('meta[name=theme-color]')].map((m) => [m.getAttribute('media'), m.content]) };
    });
    check("S1.C09", 'the manifest is linked and valid', manifest.link === '/manifest.webmanifest' && manifest.json.name === 'PaperLoop' && manifest.json.display === 'standalone' && manifest.json.scope === '/', JSON.stringify({ name: manifest.json.name, display: manifest.json.display, start: manifest.json.start_url }));
    check("S1.C10", 'manifest icons (192, 512, maskable) are served as PNG', manifest.icons.length === 3 && manifest.icons.every((i) => i.status === 200 && i.type === 'image/png'), JSON.stringify(manifest.icons.map((i) => i.src)));
    check("S1.C11", 'light and dark theme-color tags', manifest.themeColors.length === 2, JSON.stringify(manifest.themeColors));

    // Settings: the offline section.
    await page.goto(`${APP}/settings`);
    await page.waitForSelector('[data-testid=offline-settings]');
    const facts = await page.evaluate(() => ({
      readiness: document.querySelector('[data-testid=offline-files]')?.getAttribute('data-readiness'),
      controlled: document.querySelector('[data-testid=offline-controlled]')?.getAttribute('data-value'),
      connection: document.querySelector('[data-testid=offline-connection]')?.getAttribute('data-value'),
      build: document.querySelector('[data-testid=build-id]')?.textContent,
      update: document.querySelector('[data-testid=offline-update]')?.getAttribute('data-value'),
      persist: document.querySelector('[data-testid=offline-persist]')?.getAttribute('data-outcome'),
    }));
    check("S1.C12", 'Settings → Offline use shows ready, controlled, online, build e2e-1, no update, persistence not asked yet', facts.readiness === 'ready' && facts.controlled === 'true' && facts.connection === 'online' && facts.build === harness.builds[0] && facts.update === 'none' && facts.persist === 'none', JSON.stringify(facts));
    await page.screenshot({ path: `${OUT}/s1-settings-offline-en.png`, fullPage: true });

    // Persistence is asked once, after the first workspace.
    check("S1.C13", 'persistence is not requested before a workspace exists', (await page.evaluate(() => localStorage.getItem('paperloop.persist'))) === null);
    await page.goto(`${APP}/workspaces`);
    await page.getByLabel('Workspace name').fill('Install check');
    await page.getByRole('button', { name: 'Create workspace' }).click();
    await page.waitForURL(/\/w\/ws_/);
    const record = await until(() => page.evaluate(() => localStorage.getItem('paperloop.persist')), (v) => v !== null, 50);
    const parsed = record ? JSON.parse(record) : null;
    check("S1.C14", 'D4: after the first workspace, persistence was requested once and the outcome recorded', parsed !== null && ['granted', 'already', 'denied', 'unsupported', 'error'].includes(parsed.outcome), record ?? 'no record');
    await page.goto(`${APP}/settings`);
    await page.waitForSelector('[data-testid=offline-persist]');
    const shown = await page.locator('[data-testid=offline-persist]').textContent();
    check("S1.C15", 'Settings states the outcome without promising permanence', !/never|always|guarantee/i.test(shown) && shown.length > 20, shown);

    // Spanish and a phone.
    await page.evaluate(() => localStorage.setItem('paperloop.locale', 'es'));
    await page.reload();
    await page.waitForSelector('[data-testid=offline-chip][data-state=ready]');
    check("S1.C16", 'chip text (Spanish)', (await page.locator('[data-testid=offline-chip]').first().textContent()).includes('Listo para usar sin conexión'));
    await page.screenshot({ path: `${OUT}/s1-settings-offline-es.png`, fullPage: true });
    await page.setViewportSize({ width: 320, height: 700 });
    const ws = (await page.evaluate(() => localStorage.getItem('paperloop.lastWorkspace'))) ?? '';
    await page.goto(`${APP}/w/${ws}/more`);
    // The sidebar copy of the chip is hidden on phones; the More page has its own.
    await page.waitForSelector('main [data-testid=offline-chip]');
    const phone = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, chipHeight: document.querySelector('main [data-testid=offline-chip]').getBoundingClientRect().height }));
    check("S1.C17", '320 px, Spanish: the status chip fits (no horizontal overflow)', phone.overflow === 0, JSON.stringify(phone));
    await page.screenshot({ path: `${OUT}/s1-more-chip-es-320.png`, fullPage: true });
    await page.evaluate(() => localStorage.setItem('paperloop.locale', 'en'));
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${APP}/workspaces`);
    await page.waitForSelector('[data-testid=offline-chip]');
    check("S1.C18", 'still ready after a reload while online', (await until(chip, (v) => v === 'ready', 100)) === 'ready');

    check("S1.C19", 'all requests of this stage went to the app origin only', origins.size === 1 && origins.has(APP), [...origins].join(', '));
    check("S1.C20", 'no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    log.push(`ERROR ${String(e.message).split('\n')[0]}`);
    await page.screenshot({ path: `${OUT}/s1-error.png`, fullPage: true }).catch(() => {});
  }
  return { log };
}
;
