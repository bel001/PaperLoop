// Static migration of the Phase 06 callback; no eval/MCP required.
export default async (initial, harness) => {
  // Offline acceptance, stage 5a: after the update of stage 4, with the preview
  // server STOPPED and the context offline, the new version opens and works.
  const EXPECT = harness.builds[1];
  const APP = harness.origin;
  const log = [];
  const check = (id, label, ok, detail = '') => { harness.check('offline-s5a-offline-after-update', id, label, ok, detail); log.push(`${ok ? 'PASS' : 'FAIL'} ${label}`); };
  const browser = initial.context().browser();
  const ctx = browser.contexts().find((c) => c !== initial.context());
  if (!ctx) return { log: ['ERROR no browser context'] };
  for (const p of ctx.pages()) await p.close();
  const until = async (fn, ok, tries = 150) => {
    for (let i = 0; i < tries; i++) {
      const v = await fn();
      if (ok(v)) return v;
      await new Promise((r) => setTimeout(r, 100));
    }
    return fn();
  };
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    check("S5.C01", 'the preview server is stopped', (await ctx.request.get(`${APP}/sw.js`, { timeout: 3000 }).then(() => 'reachable', () => 'unreachable')) === 'unreachable');
    await ctx.setOffline(true);
    await page.goto(`${APP}/settings`);
    await page.waitForSelector('[data-testid=build-id]');
    check("S5.C02", 'offline after the update: the new version opens', (await page.locator('[data-testid=build-id]').textContent()) === EXPECT);
    const ready = await until(() => page.evaluate(() => document.querySelector('[data-testid=offline-files]')?.getAttribute('data-readiness')), (v) => v === 'ready');
    check("S5.C03", 'offline after the update: all offline files are present', ready === 'ready');
    const ws = await page.evaluate(() => localStorage.getItem('paperloop.lastWorkspace'));
    await page.goto(`${APP}/w/${ws}/history`);
    const history = await until(() => page.locator('main').textContent(), (v) => /Revision #/.test(v));
    check("S5.C04", 'offline after the update: the history of the workspace is there', /Merged 2 physical documents/.test(history));
    await page.goto(`${APP}/w/${ws}/scanner`);
    check("S5.C05", 'offline after the update: the scanner opens (new lazy chunk from the cache)', (await until(() => page.locator('h1').first().textContent(), (v) => /Scan document/.test(v))).includes('Scan document'));
    check("S5.C06", 'no page errors', errors.length === 0, errors.join(' | '));
  } catch (e) {
    log.push(`ERROR ${String(e.message).split('\n')[0]}`);
  }
  await ctx.setOffline(false);
  return { log };
}
;
