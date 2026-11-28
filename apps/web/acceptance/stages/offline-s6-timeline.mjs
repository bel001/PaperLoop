// Static migration of the Phase 06 callback; no eval/MCP required.
export default async (initial, harness) => {
  // Acceptance, stage 6: the read-only document timeline (D3), online, in the
  // stage 3 context (which holds documents merged from SYNTHETIC scans).
  // Checks a merged document (created, received by scan with quality, merged
  // with a revision link), a cancelled one (cancellation date), Spanish, and 320 px.
  const APP = harness.origin;
  const OUT = harness.output;
  const log = [];
  const check = (id, label, ok, detail = '') => { harness.check('offline-s6-timeline', id, label, ok, detail); log.push(`${ok ? 'PASS' : 'FAIL'} ${label}`); };
  const browser = initial.context().browser();
  const ctx = browser.contexts().find((c) => c !== initial.context());
  if (!ctx) return { log: ['ERROR no browser context'] };
  await ctx.setOffline(false);
  for (const p of ctx.pages()) await p.close();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const events = () => page.locator('[data-testid=document-timeline] li').evaluateAll((els) => els.map((e) => ({ kind: e.getAttribute('data-event'), text: e.textContent, link: e.querySelector('a')?.getAttribute('href') ?? null })));
  try {
    // Activate any waiting build first, so this checks the build that has the timeline.
    await page.goto(`${APP}/settings`);
    await page.waitForSelector('[data-testid=build-id]');
    const banner = await page.locator('[data-testid=offline-banner]').getAttribute('data-kind').catch(() => null);
    if (banner !== 'update') {
      await page.click('[data-testid=check-updates]');
      await page.waitForSelector('[data-testid=offline-banner][data-kind=update]', { timeout: 30000 }).catch(() => {});
    }
    if ((await page.locator('[data-testid=update-now]').count()) > 0) {
      await Promise.all([page.waitForEvent('load'), page.click('[data-testid=update-now]')]);
      await page.goto(`${APP}/settings`);
    }
    log.push(`INFO build under test: ${await page.locator('[data-testid=build-id]').textContent()}`);
    const ws = await page.evaluate(() => localStorage.getItem('paperloop.lastWorkspace'));
    await page.goto(`${APP}/w/${ws}/documents`);
    await page.waitForSelector('.doc-card');
    const merged = await page.locator('.doc-card').filter({ hasText: 'Merged' }).first().getAttribute('data-document');
    await page.goto(`${APP}/w/${ws}/documents/${merged}`);
    await page.waitForSelector('[data-testid=document-timeline]');
    const m = await events();
    check("S7.C01", 'merged document: created, received, merged, in that order', m.map((e) => e.kind).join() === 'created,received,merged', m.map((e) => e.kind).join());
    check("S7.C02", 'received by scan, with source and image quality', /Scanned/.test(m[1]?.text ?? '') && /(Camera photo|Uploaded image)/.test(m[1]?.text ?? '') && /Image quality: Good/.test(m[1]?.text ?? ''), m[1]?.text);
    check("S7.C03", 'merged links to its revision', /\/history\/rev_/.test(m[2]?.link ?? '') && /Merged in revision #\d+/.test(m[2]?.text ?? ''), m[2]?.text);
    check("S7.C04", 'the limits note says what is not recorded', /not recorded/.test(await page.locator('[data-testid=document-timeline]').textContent()));
    await page.locator('[data-testid=document-timeline]').screenshot({ path: `${OUT}/s6-timeline-merged-en.png` });

    // A new document, then cancelled.
    await page.goto(`${APP}/w/${ws}/documents`);
    await page.getByRole('button', { name: 'New document' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Create document' }).click();
    await page.waitForURL(/\/documents\/doc_/);
    await page.waitForSelector('[data-testid=document-timeline] li');
    check("S7.C05", 'open document: only "created"', (await events()).map((e) => e.kind).join() === 'created');
    await page.getByRole('button', { name: 'Cancel document' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Cancel document' }).click();
    await page.waitForSelector('[data-testid=document-timeline] li[data-event=cancelled]');
    const c = await events();
    const updatedAt = await page.evaluate(async (id) => {
      const db = await new Promise((res) => { const r = indexedDB.open('paperloop'); r.onsuccess = () => res(r.result); });
      const v = await new Promise((res) => { const q = db.transaction('checkouts').objectStore('checkouts').get(id); q.onsuccess = () => res(q.result); });
      db.close();
      return v?.updatedAt ?? null;
    }, (await page.locator('[data-testid=document-id]').textContent()).trim());
    const cancelledAt = await page.locator('[data-testid=document-timeline] li[data-event=cancelled] time').getAttribute('datetime');
    check("S7.C06", 'cancelled document: shows the cancellation date (the stored updatedAt)', c.map((e) => e.kind).join() === 'created,cancelled' && cancelledAt === updatedAt, `${cancelledAt} = ${updatedAt}`);

    // Spanish at 320 px.
    await page.evaluate(() => localStorage.setItem('paperloop.locale', 'es'));
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(`${APP}/w/${ws}/documents/${merged}`);
    await page.waitForSelector('[data-testid=document-timeline]');
    const es = await events();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check("S7.C07", 'Spanish, 320 px: translated and no horizontal overflow', /Cronología/.test(await page.locator('#doc-timeline').textContent()) && /Conciliado en la revisión/.test(es[2]?.text ?? '') && overflow === 0, `${es[2]?.text}; overflow ${overflow}`);
    await page.locator('[data-testid=document-timeline]').screenshot({ path: `${OUT}/s6-timeline-merged-es-320.png` });
    await page.evaluate(() => localStorage.setItem('paperloop.locale', 'en'));
    await page.setViewportSize({ width: 1280, height: 900 });
    check("S7.C08", 'no page errors', errors.length === 0, errors.join(' | '));
  } catch (e) {
    log.push(`ERROR ${String(e.message).split('\n')[0]}`);
    await page.screenshot({ path: `${OUT}/s6-error.png`, fullPage: true }).catch(() => {});
  }
  return { log };
}
;
