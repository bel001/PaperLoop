// Static migration of the Phase 06 callback; no eval/MCP required.
export default async (initial, harness) => {
  // Offline acceptance, stage 4: an update from build FROM to build TO,
  // online, with two tabs. Run after stage 3 and after
  //   preview.ps1 -Action build -BuildId <TO> ; preview.ps1 -Action start
  //
  // Checks: the update is offered and never applied by itself; no tab reloads
  // by itself; "Update now" is blocked by an open window, a scan under review,
  // and typed transcription text in this tab, and by unfinished work in another
  // tab; applying it reloads only the tab that asked; the other tab keeps its
  // in-memory state and shows the "updated in another tab" notice; the whole
  // domain (every IndexedDB store) is unchanged; old cached files are removed.
  //
  // The scan image is SYNTHETIC (render-synthetic-photo.mjs), not a photograph.
  // FROM is the build the context runs now; TO is the build the server serves.
  // Closing every tab lets the browser start a waiting version on the next visit,
  // so each run needs a fresh TO build.
  const FROM = harness.builds[0];
  const TO = harness.builds[1];
  const APP = harness.origin;
  const OUT = harness.output;
  const log = [];
  const check = (id, label, ok, detail = '') => { harness.check('offline-s4-update', id, label, ok, detail); log.push(`${ok ? 'PASS' : 'FAIL'} ${label}`); };
  const browser = initial.context().browser();
  const ctx = browser.contexts().find((c) => c !== initial.context());
  if (!ctx) return { log: ['ERROR no browser context from stage 3'] };
  await ctx.setOffline(false);
  for (const p of ctx.pages()) await p.close();
  const errors = [];
  const watch = (p, name) => {
    p.on('pageerror', (e) => errors.push(`${name} pageerror: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text()) && errors.push(`${name} console: ${m.text()}`));
  };
  const until = async (fn, ok, tries = 150) => {
    for (let i = 0; i < tries; i++) {
      const v = await fn();
      if (ok(v)) return v;
      await new Promise((r) => setTimeout(r, 100));
    }
    return fn();
  };
  const banner = (p) => p.evaluate(() => {
    const b = document.querySelector('[data-testid=offline-banner]');
    const button = document.querySelector('[data-testid=update-now]');
    return { kind: b?.getAttribute('data-kind') ?? null, why: document.querySelector('[data-testid=offline-banner-why]')?.textContent ?? '', updateDisabled: button ? button.disabled : null, button: button?.textContent ?? null };
  });
  // Every IndexedDB store, reduced to count, length, and a hash of its JSON (Blobs as size and type).
  const snapshot = (p) => p.evaluate(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('paperloop'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const out = {};
    for (const name of [...db.objectStoreNames].sort()) {
      const all = await new Promise((res) => { const q = db.transaction(name).objectStore(name).getAll(); q.onsuccess = () => res(q.result); });
      const text = JSON.stringify(all, (k, v) => (v instanceof Blob ? `blob:${v.size}:${v.type}` : v));
      let h = 0;
      for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
      out[name] = `${all.length}/${text.length}/${h}`;
    }
    db.close();
    return out;
  });
  const cacheList = (p) => p.evaluate(async () => {
    const names = await caches.keys();
    const cache = await caches.open(names.find((n) => n.includes('precache')));
    return { names, stored: (await cache.keys()).map((r) => new URL(r.url).pathname.replace(/^\//, '')).sort() };
  });
  const t1 = await ctx.newPage();
  const t2 = await ctx.newPage();
  watch(t1, 't1');
  watch(t2, 't2');
  const loads = { t1: 0, t2: 0 };
  t1.on('load', () => loads.t1++);
  t2.on('load', () => loads.t2++);
  try {
    await t1.goto(`${APP}/workspaces`);
    await until(() => t1.evaluate(() => document.querySelector('[data-testid=offline-chip]')?.getAttribute('data-state')), (v) => v === 'ready');
    const links = await t1.locator('a[href^="/w/ws_"]').evaluateAll((els) => els.map((e) => ({ href: e.getAttribute('href'), text: e.textContent ?? '' })));
    const food = links.find((l) => /Food bank/.test(l.text) && !/copy/.test(l.text) && /^\/w\/ws_[^/]+$/.test(l.href));
    const ws = `${APP}${food.href}`;
    await t1.goto(`${APP}/settings`);
    await t1.waitForSelector('[data-testid=build-id]');
    check("S4.C01", 'before: Settings shows the old build', (await t1.locator('[data-testid=build-id]').textContent()) === FROM);
    const oldCache = await cacheList(t1);
    const oldMain = oldCache.stored.filter((u) => /^assets\/index-.*\.js$/.test(u));

    // Tab 2: a scan under review, with a decision typed in by a person.
    await t2.goto(`${ws}/scanner`);
    await t2.setInputFiles('[data-testid=scan-upload]', `${OUT}/photo-A7-again.jpg`);
    await t2.waitForSelector('[data-testid=scan-document]', { timeout: 30000 });
    const reviewInput = t2.locator('.scan-field[data-field$=":withdraw"] input');
    await reviewInput.fill('5');
    await t1.evaluate(() => { window.__marker = 't1'; });
    await t2.evaluate(() => { window.__marker = 't2'; });
    const loadsBefore = { ...loads };

    // Ask for updates in tab 1.
    await t1.click('[data-testid=check-updates]');
    const offered = await until(() => banner(t1), (b) => b.kind === 'update', 300);
    check("S4.C02", 'the new version is offered in the tab that checked', offered.kind === 'update', JSON.stringify(offered));
    const offered2 = await until(() => banner(t2), (b) => b.kind === 'update', 100);
    check("S4.C03", 'the other tab also sees that a new version is ready', offered2.kind === 'update', offered2.kind);
    await new Promise((r) => setTimeout(r, 1500));
    const markers = [await t1.evaluate(() => window.__marker), await t2.evaluate(() => window.__marker)];
    check("S4.C04", 'no tab reloaded by itself when the update arrived', loads.t1 === loadsBefore.t1 && loads.t2 === loadsBefore.t2 && markers.join() === 't1,t2', JSON.stringify({ loads, markers }));
    check("S4.C05", 'the build is still the old one until someone chooses', (await t1.locator('[data-testid=build-id]').textContent()) === FROM);
    const waiting = await t1.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { waiting: !!r?.waiting, active: !!r?.active }; });
    check("S4.C06", 'the new worker waits; the old one stays active', waiting.waiting && waiting.active, JSON.stringify(waiting));

    // Blocked by the other tab's scan under review.
    const otherBusy = await until(() => banner(t1), (b) => /Another PaperLoop tab/.test(b.why), 80);
    check("S4.C07", 'Update now is blocked while another tab has a scan under review', otherBusy.updateDisabled === true && /Another PaperLoop tab/.test(otherBusy.why), otherBusy.why);
    await t1.screenshot({ path: `${OUT}/s4-update-blocked-other-tab-en.png`, fullPage: true });
    const ownReview = await banner(t2);
    check("S4.C08", 'tab 2 is blocked by its own scan under review', ownReview.updateDisabled === true && /scan is waiting/.test(ownReview.why), ownReview.why);

    // Blocked by this tab's own guards: an open window, then typed transcription text.
    await t1.goto(`${ws}/inventory`);
    const afterNav = await until(() => banner(t1), (b) => b.kind === 'update', 100);
    check("S4.C09", 'a tab opened later still sees the waiting version', afterNav.kind === 'update');
    await t1.getByRole('button', { name: 'Add item' }).first().click();
    await t1.waitForSelector('dialog[open]');
    const dialogBlocked = await until(() => banner(t1), (b) => /a window is open/.test(b.why), 50);
    check("S4.C10", 'Update now is blocked while a window is open in this tab', dialogBlocked.updateDisabled === true && /a window is open/.test(dialogBlocked.why), dialogBlocked.why);
    await t1.keyboard.press('Escape');
    await t1.waitForSelector('dialog[open]', { state: 'detached' });
    await t1.goto(`${ws}/documents`);
    await t1.getByRole('button', { name: 'New document' }).click();
    await t1.locator('dialog[open]').getByRole('button', { name: 'Create document' }).click();
    await t1.waitForURL(/\/documents\/doc_/);
    await t1.getByRole('link', { name: 'Transcribe' }).first().click();
    await t1.waitForURL(/\/transcribe$/);
    await t1.getByLabel('Note written on the document (optional)').fill('Counted by hand');
    const typedBlocked = await until(() => banner(t1), (b) => /transcription has text/.test(b.why), 50);
    check("S4.C11", 'Update now is blocked while a transcription has typed text', typedBlocked.updateDisabled === true && /transcription has text/.test(typedBlocked.why), typedBlocked.why);
    await t1.getByLabel('Note written on the document (optional)').fill('');

    // The typed review decision in tab 2 survived all of this.
    check("S4.C12", 'the decision typed in tab 2 is still there', (await reviewInput.inputValue()) === '5' && (await t2.evaluate(() => window.__marker)) === 't2');

    // Tab 2 leaves the review (in-app navigation) and keeps unsaved in-memory state: a search filter.
    await t2.getByRole('link', { name: 'Inventory' }).first().click();
    await t2.waitForURL(/\/inventory$/);
    await t2.getByLabel('Search').fill('Food');
    await t1.goto(`${ws}/history`);
    const free = await until(() => banner(t1), (b) => b.kind === 'update' && b.updateDisabled === false, 100);
    check("S4.C13", 'once no tab has unfinished work, Update now is enabled', free.updateDisabled === false, JSON.stringify(free));

    const before = await snapshot(t1);
    const t2LoadsBefore = loads.t2;
    const t1LoadsBefore = loads.t1;
    await t1.click('[data-testid=update-now]');
    await until(async () => loads.t1, (n) => n > t1LoadsBefore, 200);
    check("S4.C14", 'applying the update reloaded the tab that asked', loads.t1 === t1LoadsBefore + 1, `${t1LoadsBefore} → ${loads.t1}`);
    await t1.goto(`${APP}/settings`);
    await t1.waitForSelector('[data-testid=build-id]');
    check("S4.C15", 'after: Settings shows the new build', (await t1.locator('[data-testid=build-id]').textContent()) === TO);
    const readyAfter = await until(() => t1.evaluate(() => document.querySelector('[data-testid=offline-files]')?.getAttribute('data-readiness')), (v) => v === 'ready', 150);
    check("S4.C16", 'after: offline files ready and the page is controlled', readyAfter === 'ready' && (await t1.evaluate(() => navigator.serviceWorker.controller !== null)));

    // Tab 2 did not reload, kept its state, and says the app was updated elsewhere.
    const stale = await until(() => banner(t2), (b) => b.kind === 'stale', 100);
    check("S4.C17", 'tab 2 was not reloaded', loads.t2 === t2LoadsBefore && (await t2.evaluate(() => window.__marker)) === 't2', `${t2LoadsBefore} → ${loads.t2}`);
    check("S4.C18", 'tab 2 kept its in-memory state (search text)', (await t2.getByLabel('Search').inputValue()) === 'Food');
    check("S4.C19", 'tab 2 shows the "updated in another tab" notice with a Reload button', stale.kind === 'stale' && (await t2.locator('[data-testid=reload-now]').count()) === 1, stale.kind);
    await t2.screenshot({ path: `${OUT}/s4-stale-tab-en.png`, fullPage: true });

    // Old version in tab 2 asking for a file that the new version no longer has.
    const newCache = await cacheList(t1);
    const newMain = newCache.stored.filter((u) => /^assets\/index-.*\.js$/.test(u));
    const oldPdf = oldCache.stored.find((u) => /^assets\/pdf-/.test(u));
    const pdfKept = newCache.stored.includes(oldPdf);
    await t2.getByRole('link', { name: 'Documents' }).first().click();
    await t2.waitForURL(/\/documents$/);
    await t2.locator('.doc-card a').first().click();
    await t2.waitForURL(/\/documents\/doc_/);
    await t2.click('[data-testid=download-pdf]');
    // print.ts reports a failed lazy import as app.chunkFailed, shown in the PDF card (role=alert) or a toast.
    const toast = await until(() => t2.locator('main [role=alert], .toasts').allTextContents().then((a) => a.join(' ')).catch(() => ''), (v) => /could not load|downloaded|PDF/.test(v), 100);
    if (pdfKept) check("S4.C20", 'the PDF engine file has the same name in both builds, so the old tab still prints', !/could not load/.test(toast), `${oldPdf}; toast="${toast}"`);
    else check("S4.C21", 'the old tab cannot load the removed PDF engine file and says so (no blank page)', /could not load/.test(toast) && (await t2.locator('main h1').count()) > 0, `${oldPdf} removed; toast="${toast}"`);
    await t2.screenshot({ path: `${OUT}/s4-stale-tab-chunk-en.png`, fullPage: true });
    await t2.click('[data-testid=reload-now]');
    await t2.waitForLoadState('load');
    await t2.goto(`${APP}/settings`);
    check("S4.C22", 'tab 2 after its own reload: the new build', (await t2.locator('[data-testid=build-id]').textContent()) === TO);

    // Domain and cache after the update.
    const after = await snapshot(t1);
    const changed = Object.keys({ ...before, ...after }).filter((k) => before[k] !== after[k]);
    check("S4.C23", 'the whole domain is unchanged by the update (every IndexedDB store)', changed.length === 0 && Object.keys(before).length > 3, changed.length ? `changed: ${changed.join(', ')}` : `${Object.keys(before).length} stores: ${Object.entries(before).map(([k, v]) => `${k}=${v.split('/')[0]}`).join(', ')}`);
    const swList = await t1.evaluate(async () => [...new Set([...(await (await fetch('/sw.js', { cache: 'no-store' })).text()).matchAll(/"url":"([^"]+)"/g)].map((m) => m[1].replace(/^\//, '')))].sort());
    check("S4.C24", 'the cache now equals the new worker list', JSON.stringify(newCache.stored) === JSON.stringify(swList) && newCache.names.length === 1, `${newCache.stored.length} stored, ${swList.length} listed`);
    check("S4.C25", 'the old main bundle was removed from the cache', oldMain.length === 1 && !newCache.stored.includes(oldMain[0]) && newMain.length === 1 && newMain[0] !== oldMain[0], `${oldMain} → ${newMain}`);
    check("S4.C26", 'no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    return { log, ws, oldPdf, pdfKept };
  } catch (e) {
    log.push(`ERROR ${String(e.message).split('\n')[0]}`);
    await t1.screenshot({ path: `${OUT}/s4-error-t1.png`, fullPage: true }).catch(() => {});
    await t2.screenshot({ path: `${OUT}/s4-error-t2.png`, fullPage: true }).catch(() => {});
  }
  return { log };
}
;
