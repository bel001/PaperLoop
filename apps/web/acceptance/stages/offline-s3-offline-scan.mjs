// Static migration of the Phase 06 callback; no eval/MCP required.
export default async (initial, harness) => {
  // Offline acceptance, stage 3: scan, review, conflict, resolution, rescans,
  // export and import, and reopening, all with the server STOPPED and the
  // context offline.
  //
  // THE IMAGES ARE SYNTHETIC. They were rendered by render-synthetic-photo.mjs
  // from the PDFs the app generated in stage 2 (pen marks drawn in, photo
  // effects simulated). They are not photographs of printed paper.
  //
  // Expects these files in .playwright-mcp/p06/ (made by the driver):
  //   photo-A7.jpg photo-B6.jpg photo-A7-again.jpg photo-B6-again.jpg
  //   photo-A8-changed.jpg photo-A7-curled.jpg
  // and the stage 2 result as `docs` below (IDs, passed by the caller through
  // the first line of this file's companion note); the IDs are read from the app.
  const APP = harness.origin;
  const OUT = harness.output;
  const PHOTOS = harness.output;
  const log = [];
  const check = (id, label, ok, detail = '') => { harness.check('offline-s3-offline-scan', id, label, ok, detail); log.push(`${ok ? 'PASS' : 'FAIL'} ${label}`); };
  const browser = initial.context().browser();
  const ctx = browser.contexts().find((c) => c !== initial.context());
  if (!ctx) return { log: ['ERROR no browser context from stage 2'] };
  let page = await ctx.newPage();
  for (const p of ctx.pages()) if (p !== page) await p.close();
  const origins = new Set();
  const failed = [];
  const errors = [];
  ctx.on('request', (r) => origins.add(new URL(r.url()).origin));
  // net::ERR_ABORTED is the browser cancelling a request because the page navigated away; any other error is a real failure.
  ctx.on('requestfailed', (r) => (r.failure()?.errorText === 'net::ERR_ABORTED' ? null : failed.push(r.url() + ' ' + r.failure()?.errorText)));
  const watch = (p) => {
    p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text()) && errors.push(`console: ${m.text()}`));
  };
  watch(page);
  const until = async (fn, ok, tries = 150) => {
    for (let i = 0; i < tries; i++) {
      const v = await fn();
      if (ok(v)) return v;
      await new Promise((r) => setTimeout(r, 100));
    }
    return fn();
  };
  const revisionCount = () => page.evaluate(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('paperloop'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const n = await new Promise((res) => { const q = db.transaction('revisions').objectStore('revisions').count(); q.onsuccess = () => res(q.result); });
    db.close();
    return n;
  });
  const scan = async (input, file) => {
    await page.setInputFiles(`[data-testid=${input}]`, `${PHOTOS}/${file}`);
    await page.waitForSelector('[data-testid=scan-document], [data-testid=scan-error]', { timeout: 30000 });
  };
  try {
    check("S3.C01", 'the context is still offline and the server is stopped', (await ctx.request.get(`${APP}/sw.js`, { timeout: 3000 }).then(() => 'reachable', () => 'unreachable')) === 'unreachable');
    await page.goto(`${APP}/workspaces`);
    await page.waitForSelector('[data-testid=offline-chip]');
    // Find the Food bank workspace (the one with the two documents).
    await page.getByRole('link', { name: /Food bank/ }).first().click();
    await page.waitForURL(/\/w\/ws_/);
    const ws = page.url().replace(/\/$/, '');
    await page.goto(`${ws}/documents`);
    await page.waitForSelector('.doc-card');
    const ids = await page.locator('.doc-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-document')));
    // The language is the third span of the meta line (spans have no whitespace between them in textContent).
    const locales = await page.locator('.doc-card .doc-card__meta span:nth-child(3)').allTextContents();
    check("S3.C02", 'two open documents exist in the Food bank workspace', ids.length === 2 && locales.length === 2, `${ids.join(', ')} / ${locales.join(', ')}`);
    const idEn = ids.find((_, i) => locales[i] === 'EN');
    const idEs = ids.find((_, i) => locales[i] === 'ES');
    const baseRevisions = await revisionCount();

    // 7. Scan A (upload, English UI) and B (camera input, Spanish, 360 px).
    await page.goto(`${ws}/scanner`);
    await scan('scan-upload', 'photo-A7.jpg');
    const docA = await page.locator('[data-testid=scan-document]').textContent().catch(() => '');
    check("S3.C03", '7. QR decoded offline: document A identified', docA.includes(idEn.slice(0, 12)), docA);
    const readA = await page.evaluate(() => ({ withdraw: document.querySelector('.scan-field[data-field$=":withdraw"] input')?.value, status: document.querySelector('.scan-field[data-field$=":withdraw"]')?.getAttribute('data-status'), add: document.querySelector('.scan-field[data-field$=":add"]')?.getAttribute('data-status'), quality: document.querySelector('[data-testid=scan-quality]')?.getAttribute('data-quality') }));
    check("S3.C04", '7. A reads 7 (read), Received empty, quality good (SYNTHETIC image)', readA.withdraw === '7' && readA.status === 'read' && readA.add === 'empty' && readA.quality === 'good', JSON.stringify(readA));
    await page.screenshot({ path: `${OUT}/s3-scan-review-A-offline-en.png`, fullPage: true });
    await page.getByRole('button', { name: 'Submit scan' }).click();
    await page.waitForURL(/\/documents\/doc_[^/]+$/);

    await page.setViewportSize({ width: 360, height: 780 });
    await page.evaluate(() => localStorage.setItem('paperloop.locale', 'es'));
    await page.goto(`${ws}/scanner`);
    await page.waitForSelector('[data-testid=scan-camera]', { state: 'attached' });
    await scan('scan-camera', 'photo-B6.jpg');
    const readB = await page.evaluate(() => ({ withdraw: document.querySelector('.scan-field[data-field$=":withdraw"] input')?.value, quality: document.querySelector('[data-testid=scan-quality]')?.getAttribute('data-quality'), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    check("S3.C05", '7. B reads 6, quality good, no horizontal overflow (Spanish, 360 px, SYNTHETIC image)', readB.withdraw === '6' && readB.quality === 'good' && readB.overflow === 0, JSON.stringify(readB));
    await page.screenshot({ path: `${OUT}/s3-scan-review-B-offline-es-360.png`, fullPage: true });
    await page.getByRole('button', { name: 'Enviar escaneo' }).click();
    await page.waitForURL(/\/documents\/doc_[^/]+$/);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(() => localStorage.setItem('paperloop.locale', 'en'));

    // 8. The combined shortage, with the inventory untouched.
    const beforeMerge = await revisionCount();
    check("S3.C06", '8. scanning did not create a revision', beforeMerge === baseRevisions, `${baseRevisions} → ${beforeMerge}`);
    await page.goto(`${ws}/conflicts`);
    await page.waitForSelector('.review-item');
    const text = await page.locator('.review-item').first().textContent();
    check("S3.C07", '8. 13 requested, 10 available, 3 short', /13/.test(text) && /10 boxes available/.test(text) && /3 boxes short/.test(text), text.slice(0, 150));
    check("S3.C08", '8. the inventory is still 10 before confirmation', (await page.locator('[data-testid=available]').first().textContent()).includes('10'));
    await page.screenshot({ path: `${OUT}/s3-review-shortage-offline-en.png`, fullPage: true });

    // 9. Resolve 6 + 4.
    await page.getByLabel(new RegExp(`Allocate.*${idEn.slice(0, 12)}`)).fill('6');
    await page.getByLabel(new RegExp(`Allocate.*${idEs.slice(0, 12)}`)).fill('4');
    const result = await until(() => page.locator('[data-testid=result]').first().textContent().catch(() => ''), (v) => /→/.test(v));
    check("S3.C09", '9. the plan shows 10 → 0 and nothing was committed while planning', /10.*→.*0/.test(result) && (await revisionCount()) === beforeMerge, result);
    await page.getByRole('button', { name: 'Review and confirm' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Confirm merge' }).click();
    await page.waitForURL(/\/history\/rev_/);
    const afterMerge = await revisionCount();
    check("S3.C10", '9. exactly one new revision', afterMerge === beforeMerge + 1, `${beforeMerge} → ${afterMerge}`);
    await page.waitForSelector('.provenance [data-testid=entry-method]');
    const methods = await page.locator('.provenance [data-testid=entry-method]').allTextContents();
    check("S3.C11", '9. provenance: both sources recorded as scanned', methods.length === 2 && methods.every((m) => m === 'Scanned'), methods.join(', '));
    const prov = (await page.locator('.provenance').allTextContents()).join(' || ');
    check("S3.C12", '9. original requests 7 and 6 kept, allocations 6 and 4', /7 boxes/.test(prov) && /6 boxes of 7/.test(prov) && /Withdraw: 6 boxes/.test(prov) && /4 boxes of 6/.test(prov));
    await page.locator('.provenance__scan summary').first().click();
    await page.screenshot({ path: `${OUT}/s3-provenance-offline-en.png`, fullPage: true });
    await page.goto(`${ws}/inventory`);
    check("S3.C13", '9. 0 boxes left', /0 boxes/.test(await until(() => page.locator('main').textContent(), (v) => /boxes/.test(v))));

    // 10. Idempotent rescans.
    await page.goto(`${ws}/scanner`);
    await scan('scan-upload', 'photo-A7-again.jpg');
    check("S3.C14", '10. rescan A: the page says it was already received', (await page.locator('main').textContent()).includes('already received'));
    await page.getByRole('button', { name: 'Submit scan' }).click();
    check("S3.C15", '10. rescan A is a duplicate', (await until(() => page.locator('.toasts').textContent(), (v) => v.includes('same values'))).includes('same values'));
    await page.goto(`${ws}/scanner`);
    await scan('scan-upload', 'photo-B6-again.jpg');
    await page.getByRole('button', { name: 'Submit scan' }).click();
    check("S3.C16", '10. rescan B is a duplicate', (await until(() => page.locator('.toasts').textContent(), (v) => v.includes('same values'))).includes('same values'));
    await page.goto(`${ws}/scanner`);
    await scan('scan-upload', 'photo-A8-changed.jpg');
    await page.getByRole('button', { name: 'Submit scan' }).click();
    const refused = await until(() => page.locator('#scan-submit-error').textContent().catch(() => ''), (v) => v.length > 0);
    check("S3.C17", '10. a rescan that reads a different value is refused', refused.includes('different content'), refused);
    check("S3.C18", '10. none of the rescans created a revision', (await revisionCount()) === afterMerge);
    await page.screenshot({ path: `${OUT}/s3-rescan-refused-offline-en.png`, fullPage: true });
    await page.goto(`${ws}/scanner`);
    await scan('scan-upload', 'photo-A7-curled.jpg');
    const curled = await page.evaluate(() => ({ value: document.querySelector('.scan-field[data-field$=":withdraw"] input')?.value ?? 'n/a', status: document.querySelector('.scan-field[data-field$=":withdraw"]')?.getAttribute('data-status') ?? 'n/a', quality: document.querySelector('[data-testid=scan-quality]')?.getAttribute('data-quality') ?? 'n/a' }));
    // The requirement (Phase 05): a curled page is never read as another number. An empty field must be left for a person (status is not "read").
    check("S3.C19", '10. a curled page is never read as another number; an unread field is left for a person (SYNTHETIC image)', (curled.value === '7') || (curled.value === '' && curled.status !== 'read'), JSON.stringify(curled));
    await page.screenshot({ path: `${OUT}/s3-curled-offline-en.png`, fullPage: true });

    // 12. Export, then import as a copy, offline.
    await page.goto(`${APP}/workspaces`);
    const card = page.locator('li, article').filter({ hasText: 'Food bank' }).first();
    const [download] = await Promise.all([page.waitForEvent('download'), card.getByRole('button', { name: /Export/ }).first().click()]);
    const exportName = download.suggestedFilename();
    await download.saveAs(`${OUT}/${exportName}`);
    const exported = await page.evaluate(async () => null);
    void exported;
    check("S3.C20", '12. an export file was produced offline', /\.json$/.test(exportName), exportName);
    await page.setInputFiles('[data-testid=import-file]', `${OUT}/${exportName}`);
    await page.waitForSelector('dialog[open]');
    await page.locator('dialog[open]').getByRole('button', { name: 'Import as a copy' }).click();
    await page.waitForSelector('dialog[open]', { state: 'detached' });
    // After "Import as a copy" the app opens the new workspace by itself.
    await page.waitForURL(/\/w\/ws_/, { timeout: 15000 });
    const copyHref = new URL(page.url()).pathname.replace(/\/$/, '');
    const copyTitle = await until(() => page.locator('h1').first().textContent().catch(() => ''), (v) => /\(copy\)/.test(v));
    check("S3.C21", '12. the export was imported as a copy offline and opened as a new workspace', copyHref !== new URL(ws).pathname && /Food bank \(copy\)/.test(copyTitle), `${copyHref} / ${copyTitle.trim()}`);
    await page.screenshot({ path: `${OUT}/s3-import-copy-offline-en.png`, fullPage: true });
    await page.goto(`${APP}${copyHref}/inventory`);
    const copyInv = await until(() => page.locator('main').textContent(), (v) => /boxes/.test(v));
    check("S3.C22", '12. the copy has the same inventory (0 boxes) and its merged history', /0 boxes/.test(copyInv));
    check("S3.C23", '12. the copy kept the scan provenance', await (async () => {
      await page.goto(`${APP}${copyHref}/history`);
      await until(() => page.locator('main').textContent(), (v) => /Merged 2 physical documents/.test(v) || /merge/i.test(v));
      const link = page.locator('a[href*="/history/rev_"]').first();
      await link.click();
      await page.waitForSelector('.provenance');
      return (await page.locator('.provenance [data-testid=entry-method]').allTextContents()).every((m) => m === 'Scanned');
    })());

    // 11. Close everything and reopen in the same profile.
    for (const p of ctx.pages()) await p.close();
    page = await ctx.newPage();
    watch(page);
    await page.goto(`${ws}/documents`);
    await page.waitForSelector('.doc-card');
    const statuses = await page.locator('.doc-card').allTextContents();
    check("S3.C24", '11. after closing every tab and reopening: both documents are merged', statuses.length === 2 && statuses.every((s) => /Merged/.test(s)), statuses.map((s) => s.slice(0, 40)).join(' | '));
    await page.goto(`${ws}/inventory`);
    check("S3.C25", '11. after reopening: 0 boxes', /0 boxes/.test(await until(() => page.locator('main').textContent(), (v) => /boxes/.test(v))));
    check("S3.C26", '11. after reopening: still ready, still offline', (await until(() => page.evaluate(() => document.querySelector('[data-testid=offline-chip]')?.getAttribute('data-state')), (v) => v === 'ready')) === 'ready' && (await page.evaluate(() => navigator.onLine)) === false);

    // 14. Network evidence for the whole stage.
    const unexpected = failed.filter((u) => !u.includes('does-not-exist'));
    check("S3.C27", '14. every request of this stage went to the app origin', [...origins].every((o) => o === APP), [...origins].join(', '));
    check("S3.C28", '14. no request failed', unexpected.length === 0, unexpected.slice(0, 3).join(', '));
    check("S3.C29", 'no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    log.push(`ERROR ${String(e.message).split('\n')[0]}`);
    await page.screenshot({ path: `${OUT}/s3-error.png`, fullPage: true }).catch(() => {});
  }
  return { log };
}
;
