// Static migration of the Phase 06 callback; no eval/MCP required.
export default async (initial, harness) => {
  // Offline acceptance, stage 5b, online, server serving build TO while the
  // context runs build FROM:
  //   - a failed update (one file of the new version is blocked): the app keeps
  //     working, stays "ready", and Settings says the new version could not be saved;
  //   - a browser without BroadcastChannel: the update asks for confirmation;
  //   - a missing offline file: reported as incomplete, then repaired online;
  //   - persistence: the "error" and "unsupported" outcomes (browser APIs stubbed);
  //   - Settings screenshots in Spanish and dark theme at 320 px and 1280 px.
  const FROM = harness.builds[1];
  const TO = harness.builds[2];
  const APP = harness.origin;
  const OUT = harness.output;
  const log = [];
  const check = (id, label, ok, detail = '') => { harness.check('offline-s5b-faults', id, label, ok, detail); log.push(`${ok ? 'PASS' : 'FAIL'} ${label}`); };
  const browser = initial.context().browser();
  const ctx = browser.contexts().find((c) => c !== initial.context());
  if (!ctx) return { log: ['ERROR no browser context'] };
  await ctx.setOffline(false);
  for (const p of ctx.pages()) await p.close();
  const until = async (fn, ok, tries = 150) => {
    for (let i = 0; i < tries; i++) {
      const v = await fn();
      if (ok(v)) return v;
      await new Promise((r) => setTimeout(r, 100));
    }
    return fn();
  };
  const facts = (p) => p.evaluate(() => ({
    build: document.querySelector('[data-testid=build-id]')?.textContent ?? null,
    readiness: document.querySelector('[data-testid=offline-files]')?.getAttribute('data-readiness') ?? null,
    fault: document.querySelector('[data-testid=offline-files]')?.getAttribute('data-fault') ?? null,
    update: document.querySelector('[data-testid=offline-update]')?.getAttribute('data-value') ?? null,
    check: document.querySelector('[data-testid=offline-check]')?.textContent ?? null,
    banner: document.querySelector('[data-testid=offline-banner]')?.getAttribute('data-kind') ?? null,
    why: document.querySelector('[data-testid=offline-banner-why]')?.textContent ?? '',
    button: document.querySelector('[data-testid=update-now]')?.textContent ?? null,
    persist: document.querySelector('[data-testid=offline-persist]')?.getAttribute('data-outcome') ?? null,
  }));
  const errors = [];
  const watch = (p, n) => p.on('pageerror', (e) => errors.push(`${n}: ${e.message}`));
  const pages = [];
  // Arm the fault BEFORE any online navigation can discover the new worker.
  // Otherwise the probe can finish installing it and closing the probe can
  // activate it, making the historical failed-update scenario untestable.
  const blocked = [];
  const route = /\/assets\/index-[^/]+\.js$/;
  await ctx.route(route, (r) => (blocked.push(r.request().url().split('/').pop()), r.abort()));
  try {
    // Steps 1 and 2 need the context on FROM; on a rerun after they passed (context already on TO) they are skipped.
    const probe = await ctx.newPage();
    await probe.goto(`${APP}/settings`);
    await probe.waitForSelector('[data-testid=build-id]');
    const rerun = (await facts(probe)).build === TO;
    await probe.close();
    let b;
    if (rerun) log.push('SKIP steps 1-2: the context already runs the new build (they passed in an earlier pass)');
    if (!rerun) {
    // 1. Failed update: the new main bundle cannot be downloaded by the installing worker.
    const a = await ctx.newPage();
    pages.push(a);
    watch(a, 'a');
    await a.goto(`${APP}/settings`);
    await a.waitForSelector('[data-testid=build-id]');
    check("S6.C01", 'before: the context runs the old build', (await facts(a)).build === FROM);
    await a.click('[data-testid=check-updates]');
    const failed = await until(() => facts(a), (f) => /could not be saved/.test(f.check ?? ''), 300);
    check("S6.C02", 'failed update: Settings says the new version could not be saved', /could not be saved/.test(failed.check ?? ''), JSON.stringify({ check: failed.check, blocked }));
    check("S6.C03", 'failed update: still ready, no update offered, same build', failed.readiness === 'ready' && failed.update === 'none' && failed.banner !== 'update' && failed.build === FROM, JSON.stringify(failed));
    await a.getByRole('link', { name: 'Inventory' }).first().click();
    check("S6.C04", 'failed update: the app keeps working', (await until(() => a.locator('h1').first().textContent(), (v) => /Inventory/.test(v))).includes('Inventory'));
    await a.screenshot({ path: `${OUT}/s5-failed-update-en.png`, fullPage: true });
    await ctx.unroute(route);

    // 2. A browser without BroadcastChannel: the update needs an explicit confirmation.
    // Keep an old client alive while changing pages so a waiting worker cannot
    // activate merely because the harness closed the last old-version tab.
    const anchor=await ctx.newPage();
    await anchor.goto(`${APP}/settings`);
    await a.close();
    pages.length = 0;
    b = await ctx.newPage();
    pages.push(b);
    watch(b, 'b');
    await b.addInitScript(() => { delete window.BroadcastChannel; });
    await b.goto(`${APP}/settings`);
    await b.waitForSelector('[data-testid=build-id]');
    check("S6.C05", 'without BroadcastChannel: the page has no channel', (await b.evaluate(() => typeof window.BroadcastChannel)) === 'undefined');
    await b.click('[data-testid=check-updates]');
    const offered = await until(() => facts(b), (f) => f.banner === 'update', 300);
    check("S6.C06", 'without BroadcastChannel: the new version is offered with a warning and a confirm button', offered.banner === 'update' && /cannot tell whether PaperLoop is open in other tabs/.test(offered.why) && offered.button === 'Confirm and update', JSON.stringify({ why: offered.why, button: offered.button }));
    await b.screenshot({ path: `${OUT}/s5-no-channel-confirm-en.png`, fullPage: true });
    let loads = 0;
    b.on('load', () => loads++);
    await b.click('[data-testid=update-now]');
    await until(async () => loads, (n) => n > 0, 200);
    await b.waitForSelector('[data-testid=build-id]');
    check("S6.C07", 'without BroadcastChannel: after confirming, this tab reloads into the new build', (await until(() => facts(b), (f) => f.build === TO)).build === TO);
    await anchor.close();
    } else {
      b = await ctx.newPage();
      watch(b, 'b');
      await b.goto(`${APP}/settings`);
      await b.waitForSelector('[data-testid=build-id]');
    }

    // 3. A missing offline file is reported and repaired online.
    const removed = await b.evaluate(async () => {
      const cache = await caches.open((await caches.keys()).find((n) => n.includes('precache')));
      const key = (await cache.keys()).find((r) => new URL(r.url).pathname === '/icon-512.png');
      return key ? (await cache.delete(key), new URL(key.url).pathname) : null;
    });
    await b.reload();
    await b.waitForSelector('[data-testid=offline-files]');
    const incomplete = await until(() => facts(b), (f) => f.fault === 'incomplete', 150);
    check("S6.C08", 'a removed offline file is detected (incomplete, chip and banner say so)', removed !== null && incomplete.readiness === 'failed' && incomplete.fault === 'incomplete' && incomplete.banner === 'failed', JSON.stringify({ removed, readiness: incomplete.readiness, fault: incomplete.fault, banner: incomplete.banner }));
    await b.screenshot({ path: `${OUT}/s5-incomplete-en.png`, fullPage: true });
    await b.click('[data-testid=repair-offline]');
    const repaired = await until(() => facts(b), (f) => f.readiness === 'ready', 200);
    check("S6.C09", 'Repair offline files restores it online', repaired.readiness === 'ready' && (await b.evaluate(async () => !!(await (await caches.open((await caches.keys()).find((n) => n.includes('precache')))).keys()).some((r) => new URL(r.url).pathname === '/icon-512.png'))), repaired.readiness);

    // 4. Persistence outcomes with the browser API stubbed (the real headless outcome, "denied", is covered in stage 1).
    for (const [name, script, expected] of [
      ['error', () => { StorageManager.prototype.persisted = () => Promise.resolve(false); StorageManager.prototype.persist = () => Promise.reject(new Error('stubbed failure')); }, 'error'],
      ['unsupported', () => { StorageManager.prototype.persisted = () => Promise.resolve(false); Object.defineProperty(StorageManager.prototype, 'persist', { value: undefined, configurable: true }); }, 'unsupported'],
    ]) {
      const p = await ctx.newPage();
      await p.addInitScript(script);
      await p.goto(`${APP}/settings`);
      const button = p.locator('section[aria-labelledby=set-storage] button.button--secondary').first();
      await button.waitFor();
      await button.click();
      const outcome = await until(() => facts(p), (f) => f.persist === expected, 50);
      const text = await p.locator('[data-testid=offline-persist]').textContent();
      check("S6.C10", `persistence "${name}" is shown honestly`, outcome.persist === expected && !/never|always|guarantee/i.test(text), text);
      await p.close();
    }

    // 5. Spanish, dark theme, 320 px and 1280 px.
    await b.evaluate(() => { localStorage.setItem('paperloop.locale', 'es'); localStorage.setItem('paperloop.theme', 'dark'); });
    await b.reload();
    await b.waitForSelector('[data-testid=offline-settings]');
    for (const width of [320, 1280]) {
      await b.setViewportSize({ width, height: 900 });
      const overflow = await b.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check("S6.C11", `Spanish, dark, ${width} px: no horizontal overflow`, overflow === 0, String(overflow));
      await b.locator('[data-testid=offline-settings]').screenshot({ path: `${OUT}/s5-settings-offline-es-dark-${width}.png` });
    }
    const title = await b.locator('#set-offline').textContent();
    check("S6.C12", 'Spanish Settings section title', /Uso sin conexión/.test(title), title);
    await b.evaluate(() => { localStorage.setItem('paperloop.locale', 'en'); localStorage.setItem('paperloop.theme', 'system'); });
    check("S6.C13", 'no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    log.push(`ERROR ${String(e.message).split('\n')[0]}`);
    for (const p of ctx.pages()) await p.screenshot({ path: `${OUT}/s5-error-${ctx.pages().indexOf(p)}.png`, fullPage: true }).catch(() => {});
  }
  return { log };
}
;
