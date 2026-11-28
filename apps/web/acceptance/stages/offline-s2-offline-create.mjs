// Static migration of the Phase 06 callback; no eval/MCP required.
export default async (initial, harness) => {
  // Offline acceptance, stage 2: everything happens with the server STOPPED and
  // the browser context set offline. Run after stage 1 and after
  //   preview.ps1 -Action stop
  //
  // Checks 3 to 6 of the plan, plus direct navigation to internal routes, and
  // the first use of the scanner route and the PDF engine, offline.
  // Leaves the context open for stage 3. Returns the document IDs.
  const APP = harness.origin;
  const OUT = harness.output;
  const log = [];
  const check = (id, label, ok, detail = '') => { harness.check('offline-s2-offline-create', id, label, ok, detail); log.push(`${ok ? 'PASS' : 'FAIL'} ${label}`); };
  const browser = initial.context().browser();
  const ctx = browser.contexts().find((c) => c !== initial.context());
  if (!ctx) return { log: ['ERROR no browser context from stage 1'] };
  let page = ctx.pages()[0] ?? (await ctx.newPage());
  const until = async (fn, ok, tries = 200) => {
    for (let i = 0; i < tries; i++) {
      const v = await fn();
      if (ok(v)) return v;
      await new Promise((r) => setTimeout(r, 100));
    }
    return fn();
  };
  const origins = new Set();
  const failed = [];
  const errors = [];
  ctx.on('request', (r) => origins.add(new URL(r.url()).origin));
  // net::ERR_ABORTED is the browser cancelling a request because the page navigated away (seen on fonts); any other error is a real failure.
  ctx.on('requestfailed', (r) => (r.failure()?.errorText === 'net::ERR_ABORTED' ? null : failed.push(r.url() + ' ' + r.failure()?.errorText)));
  const watch = (p) => {
    p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text()) && errors.push(`console: ${m.text()}`));
  };
  watch(page);
  const chip = () => page.evaluate(() => document.querySelector('[data-testid=offline-chip]')?.getAttribute('data-state') ?? null);
  try {
    // The server is really down, and the context is offline.
    const probe = await ctx.request.get(`${APP}/sw.js`, { timeout: 3000 }).then(() => 'reachable', () => 'unreachable');
    check("S2.C01", 'the preview server is stopped (a direct request cannot connect)', probe === 'unreachable', probe);
    await ctx.setOffline(true);
    const persistBefore = await page.evaluate(() => localStorage.getItem('paperloop.persist'));

    // 4. Reload and direct navigation to internal routes, offline.
    await page.goto(`${APP}/workspaces`);
    check("S2.C02", '4. reload offline: the app opens', (await until(chip, (v) => v !== null)) !== null);
    check("S2.C03", 'the status is still "ready" offline (readiness is not connection)', (await until(chip, (v) => v === 'ready')) === 'ready');
    const online = await page.evaluate(() => navigator.onLine);
    const banner = await page.locator('[data-testid=offline-banner]').getAttribute('data-kind').catch(() => null);
    check("S2.C04", 'the connection is reported offline and the banner says so calmly', online === false && banner === 'offline', `onLine=${online}, banner=${banner}`);
    check("S2.C05", 'banner text (English)', (await page.locator('[data-testid=offline-banner]').textContent()).includes('Your data is on this device'));
    await page.screenshot({ path: `${OUT}/s2-offline-banner-en.png`, fullPage: true });
    const ws = await page.evaluate(() => localStorage.getItem('paperloop.lastWorkspace'));
    let scannerChunk = [];
    for (const [name, path, expect] of [
      ['settings', '/settings', 'Settings'],
      ['an existing workspace documents page', `/w/${ws}/documents`, 'Documents'],
      ['an existing workspace history page', `/w/${ws}/history`, 'History'],
      ['the scanner route (first visit, lazy chunk)', `/w/${ws}/scanner`, 'Scan document'],
      ['an unknown internal route', '/no/such/page', 'Page not found'],
    ]) {
      const response = await page.goto(`${APP}${path}`);
      const h1 = await until(() => page.locator('h1').first().textContent().catch(() => ''), (v) => v.includes(expect), 100);
      check("S2.C06", `4. direct navigation offline: ${name}`, h1.includes(expect), `status=${response?.status()}, h1="${h1.trim()}"`);
      if (path.endsWith('/scanner')) {
        scannerChunk = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /ScannerPage-/.test(e.name)).map((e) => ({ name: e.name.split('/').pop(), transferSize: e.transferSize })));
      }
    }
    check("S2.C07", 'the scanner chunk was served from the offline cache (no network transfer)', scannerChunk.length === 1 && scannerChunk[0].transferSize === 0, JSON.stringify(scannerChunk));
    const missing = await page.evaluate(() => fetch('/assets/does-not-exist-123.js').then((r) => `HTTP ${r.status}, ${r.headers.get('content-type')}`).catch(() => 'network error'));
    check("S2.C08", 'a missing file is not answered with HTML', missing === 'network error', missing);

    // Reopen: close the page, open a new one in the same profile.
    await page.close();
    page = await ctx.newPage();
    watch(page);
    await page.goto(`${APP}/w/${ws}/documents`);
    check("S2.C09", '4. reopen offline: a new tab opens the workspace', (await until(() => page.locator('h1').first().textContent().catch(() => ''), (v) => v.includes('Documents'), 100)).includes('Documents'));

    // 5. Create the inventory offline.
    await page.goto(`${APP}/workspaces`);
    await page.getByLabel('Workspace name').fill('Food bank');
    await page.getByRole('button', { name: 'Create workspace' }).click();
    await page.waitForURL(/\/w\/ws_/);
    const foodWs = page.url();
    await page.goto(`${foodWs}/inventory`);
    await page.getByRole('button', { name: 'Add item' }).first().click();
    const d = page.locator('dialog[open]');
    await d.getByLabel('Item name').fill('Food boxes');
    await d.getByLabel('Unit of measure').selectOption('box');
    await d.getByLabel('Initial quantity').fill('10');
    await d.getByRole('button', { name: 'Add item' }).click();
    await page.waitForSelector('dialog[open]', { state: 'detached' });
    // Dialog removal can precede Dexie's live-query render. Wait for the
    // committed inventory projection, not an arbitrary timer or a fake pass.
    const inventoryText=await until(()=>page.locator('main').textContent(),(text)=>text.includes('10 boxes'));
    check("S2.C10", '5. inventory created offline: Food boxes, 10', inventoryText.includes('10 boxes'));
    const persistAfter = await page.evaluate(() => localStorage.getItem('paperloop.persist'));
    check("S2.C11", 'D4: creating another workspace did not ask for persistence again', persistBefore !== null && persistBefore === persistAfter, persistAfter);

    // 6. Two documents from the same revision; PDFs generated offline (first use of the PDF engine).
    const pdfs = [];
    let pdfChunks = [];
    const newDoc = async (locale) => {
      await page.goto(`${foodWs}/documents`);
      await page.getByRole('button', { name: 'New document' }).click();
      await page.locator('dialog[open]').getByLabel('Document language').selectOption(locale);
      await page.locator('dialog[open]').getByRole('button', { name: 'Create document' }).click();
      await page.waitForURL(/\/documents\/doc_/);
      const id = (await page.locator('[data-testid=document-id]').textContent()).trim();
      await page.evaluate(() => {
        window.__pdfBlobs = [];
        const original = URL.createObjectURL.bind(URL);
        URL.createObjectURL = (blob) => (window.__pdfBlobs.push(blob), original(blob));
      });
      const base = (await page.locator('main').textContent()).match(/Revision #(\d+)/)?.[1] ?? '?';
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-testid=download-pdf]')]);
      const file = `document-${locale}-${id.slice(4, 12)}.pdf`;
      await download.saveAs(`${OUT}/${file}`);
      pdfChunks = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\/pdf-/.test(e.name)).map((e) => ({ name: e.name.split('/').pop(), transferSize: e.transferSize })));
      const info = await until(() => page.evaluate(async () => {
        const blob = window.__pdfBlobs.at(-1);
        if (!blob) return null;
        const bytes = new Uint8Array(await blob.arrayBuffer());
        return { header: String.fromCharCode(...bytes.slice(0, 5)), size: bytes.length };
      }), (v) => v !== null, 50);
      pdfs.push({ id, locale, file, base, ...info });
      return id;
    };
    const A = await newDoc('en');
    await page.screenshot({ path: `${OUT}/s2-document-pdf-offline-en.png`, fullPage: true });
    const B = await newDoc('es');
    check("S2.C12", '6. two independently identifiable documents', A !== B && /^doc_/.test(A) && /^doc_/.test(B), `${A} / ${B}`);
    check("S2.C13", '6. the PDFs were generated offline and are real PDFs', pdfs.every((p) => p.header === '%PDF-' && p.size > 5000), JSON.stringify(pdfs.map((p) => [p.file, p.size, p.header])));
    check("S2.C14", '6. both documents come from the same base revision', new Set(pdfs.map((p) => p.base)).size === 1, pdfs.map((p) => p.base).join(', '));
    check("S2.C15", 'the PDF engine chunk was served from the offline cache', pdfChunks.length >= 1 && pdfChunks.every((c) => c.transferSize === 0), JSON.stringify(pdfChunks));

    // Network evidence.
    const unexpectedFailures = failed.filter((u) => !u.includes('does-not-exist-123'));
    check("S2.C16", 'every request in this stage was to the app origin', [...origins].every((o) => o === APP), [...origins].join(', '));
    check("S2.C17", 'no request failed except the deliberate missing-file probe', unexpectedFailures.length === 0, unexpectedFailures.slice(0, 3).join(', '));
    check("S2.C18", 'no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.pages()[0].screenshot({ path: `${OUT}/s2-end.png` });
    return { log, workspaceUrl: foodWs, documents: pdfs };
  } catch (e) {
    log.push(`ERROR ${String(e.message).split('\n')[0]}`);
    await page.screenshot({ path: `${OUT}/s2-error.png`, fullPage: true }).catch(() => {});
  }
  return { log };
}
;
