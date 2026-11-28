// Static migration of the Phase 06 callback; no eval/MCP required.
export default async (initial, harness) => {
  // Offline acceptance, stage 0: an interrupted first installation.
  // Needs: production preview on :4173 (preview.ps1), build e2e-1. Run through
  // Playwright MCP `browser_run_code_unsafe` with `filename`.
  //
  // A lazy chunk is made unreachable for the service worker's precache while it
  // installs. The install must fail visibly, the app must keep working online,
  // and a retry after the fault is gone must reach "ready".
  const APP = harness.origin;
  const OUT = harness.output;
  const log = [];
  const check = (id, label, ok, detail = '') => { harness.check('offline-s0-interrupted-install', id, label, ok, detail); log.push(`${ok ? 'PASS' : 'FAIL'} ${label}`); };
  const browser = initial.context().browser();
  for (const c of browser.contexts()) if (c !== initial.context()) await c.close();
  // The app follows the browser language; the checks below read English texts.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const state = () => page.evaluate(() => document.querySelector('[data-testid=offline-chip]')?.getAttribute('data-state') ?? null);
  const until = async (fn, ok, tries = 150) => {
    for (let i = 0; i < tries; i++) {
      const v = await fn();
      if (ok(v)) return v;
      await new Promise((r) => setTimeout(r, 100));
    }
    return fn();
  };
  try {
    const blocked = [];
    await ctx.route('**/assets/pdf-*.js', (route) => {
      blocked.push(route.request().url());
      return route.abort('failed');
    });
    await page.goto(`${APP}/workspaces`);
    check("S0.C01", 'the service worker precache requests can be intercepted by the harness', true, 'checked below by the number of blocked requests');
    const failed = await until(state, (v) => v === 'failed' || v === 'ready', 200);
    check("S0.C02", 'SW install requests were blocked by the harness', blocked.length > 0, `${blocked.length} request(s) to ${blocked[0] ?? 'none'}`);
    check("S0.C03", 'interrupted install is reported as failed, not ready', failed === 'failed', `chip=${failed}`);
    const banner = await page.locator('[data-testid=offline-banner]').getAttribute('data-kind').catch(() => null);
    check("S0.C04", 'a banner explains it and offers a retry', banner === 'failed' && (await page.locator('[data-testid=retry-offline]').count()) === 1, `banner=${banner}`);
    check("S0.C05", 'the page is not controlled by a worker that never installed', (await page.evaluate(() => navigator.serviceWorker.controller === null)) === true);
    await page.screenshot({ path: `${OUT}/s0-install-failed-en.png`, fullPage: true });

    // The app still works online while offline preparation failed.
    await page.getByLabel('Workspace name').fill('Works while install failed');
    await page.getByRole('button', { name: 'Create workspace' }).click();
    await page.waitForURL(/\/w\/ws_/);
    check("S0.C06", 'the app still works online after the failed install', true, page.url());
    await page.goto(`${APP}/settings`);
    await page.waitForSelector('[data-testid=offline-files][data-readiness=failed]');
    const facts = await page.evaluate(() => ({
      files: document.querySelector('[data-testid=offline-files]')?.getAttribute('data-fault'),
      readiness: document.querySelector('[data-testid=offline-files]')?.getAttribute('data-readiness'),
      text: document.querySelector('[data-testid=offline-files]')?.textContent,
    }));
    check("S0.C07", 'Settings names the failure (install)', facts.files === 'install' && facts.readiness === 'failed', JSON.stringify(facts));

    // The fault goes away; Retry registers again and the install completes.
    await ctx.unroute('**/assets/pdf-*.js');
    await page.goto(`${APP}/workspaces`);
    await until(state, (v) => v === 'ready' || v === 'failed', 5);
    if ((await state()) === 'failed') await page.locator('[data-testid=retry-offline]').click();
    const recovered = await until(state, (v) => v === 'ready', 200);
    check("S0.C08", 'after the fault is gone, a retry reaches ready', recovered === 'ready', `chip=${recovered}`);
    await page.screenshot({ path: `${OUT}/s0-recovered-en.png` });
    check("S0.C09", 'no uncaught page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  } catch (e) {
    log.push(`ERROR ${String(e.message).split('\n')[0]}`);
    await page.screenshot({ path: `${OUT}/s0-error.png`, fullPage: true }).catch(() => {});
  }
  await ctx.close();
  return { log };
}
;
