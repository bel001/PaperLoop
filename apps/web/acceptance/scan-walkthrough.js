// Phase 05 browser acceptance walkthrough (10-box scenario through scans).
//
// How it runs: start the dev server (`corepack pnpm dev:web`, port 5173),
// then pass this file to the Playwright MCP tool `browser_run_code_unsafe` with
// `filename`. It is a single async function that receives the MCP page.
// Screenshots and the downloaded PDFs go to `.playwright-mcp/p05/` (ignored).
//
// The images it scans are SYNTHETIC: each one is rendered with pdf.js
// (`pdfjs-dist`, dev dependency) from the PDF the app really downloaded,
// with pen marks drawn in and simulated photo effects. They are not
// photographs of printed paper, which the owner checks by hand.
async (initial) => {
  // Phase 05 acceptance walkthrough. The images are rendered from the REAL
  // PDFs the app downloads (pdf.js), with pen marks drawn in and a simulated
  // photo (rotation, keystone, blur, noise, uneven light). They are not
  // photographs of printed paper.
  const APP = 'http://localhost:5173';
  const OUT = '.playwright-mcp/p05';
  const browser = initial.context().browser();
  const log = [];
  const errors = [];
  const check = (label, ok, detail = '') => log.push(`${ok ? 'PASS' : 'FAIL'} ${label}${detail ? ` (${detail})` : ''}`);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(() => {
    window.__blobs = [];
    const original = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (b) => {
      window.__blobs.push(b);
      return original(b);
    };
  });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  const until = async (fn, ok, tries = 120) => { for (let i = 0; i < tries; i++) { const v = await fn(); if (ok(v)) return v; await new Promise((r) => setTimeout(r, 100)); } return fn(); };
  const setLocale = async (l) => { await page.evaluate((x) => localStorage.setItem('paperloop.locale', x), l); };
  const revisionCount = () => page.evaluate(async () => {
    const dbs = await indexedDB.databases();
    const name = dbs.map((d) => d.name).find((n) => /paperloop/i.test(n));
    const db = await new Promise((res, rej) => { const r = indexedDB.open(name); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const n = await new Promise((res) => { const q = db.transaction('revisions').objectStore('revisions').count(); q.onsuccess = () => res(q.result); });
    db.close();
    return n;
  });

  // Renders a PDF (base64) with pdf.js, fills bubbles, and simulates a photo. Returns JPEG data URLs.
  const makePhoto = (pdfBase64, marks, variant) => page.evaluate(async ({ pdfBase64, marks, variant }) => {
    const pdfjs = await import('/node_modules/pdfjs-dist/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = '/node_modules/pdfjs-dist/build/pdf.worker.mjs';
    const bytes = Uint8Array.from(atob(pdfBase64), (c) => c.charCodeAt(0));
    const pdf = await pdfjs.getDocument({ data: bytes }).promise;
    const p1 = await pdf.getPage(1);
    const text = (await p1.getTextContent()).items.map((i) => i.str).join(' ');
    const viewport = p1.getViewport({ scale: 150 / 72 });
    const sheet = document.createElement('canvas');
    sheet.width = Math.round(viewport.width);
    sheet.height = Math.round(viewport.height);
    const sctx = sheet.getContext('2d');
    await p1.render({ canvasContext: sctx, viewport, canvas: sheet }).promise;
    const clean = sheet.toDataURL('image/png');
    // Pen marks at template v1 positions: x = 46 + 5.2 d (withdraw), y = 80 + 25 line + row.
    const mm = sheet.width / 210;
    let seed = variant.seed;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (const m of marks) {
      const x = ((m.field === 'withdraw' ? 46 : 130) + 5.2 * m.digit) * mm;
      const y = (80 + 25 * m.line + { 100: 11, 10: 16, 1: 21 }[m.place]) * mm;
      sctx.fillStyle = 'rgba(25, 30, 70, 0.93)';
      sctx.beginPath();
      for (let k = 0; k <= 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        const r = (1.5 + rnd() * 0.3) * mm;
        const px = x + Math.cos(a) * r + (rnd() - 0.5) * 0.2 * mm;
        const py = y + Math.sin(a) * r + (rnd() - 0.5) * 0.2 * mm;
        k ? sctx.lineTo(px, py) : sctx.moveTo(px, py);
      }
      sctx.fill();
    }
    // Simulated photo.
    const W = 1500, H = 2000;
    const photo = document.createElement('canvas');
    photo.width = W;
    photo.height = H;
    const c = photo.getContext('2d');
    const bg = c.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#6d5a45');
    bg.addColorStop(1, '#3f3428');
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);
    // Destination quad: rotated page, top edge narrower (true perspective of a flat sheet,
    // or, with variant.bend, a non-projective bend that no homography can describe).
    const scale = (H * 0.86) / sheet.height;
    const hw = (sheet.width * scale) / 2, hh = (sheet.height * scale) / 2;
    const k = variant.keystone;
    const rot = (variant.angle * Math.PI) / 180;
    const quad = [[-hw * (1 - k), -hh], [hw * (1 - k), -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [W / 2 + x * Math.cos(rot) - y * Math.sin(rot), H / 2 + x * Math.sin(rot) + y * Math.cos(rot)]);
    const src = [[0, 0], [sheet.width, 0], [sheet.width, sheet.height], [0, sheet.height]];
    // Homography dst -> src (8x8 Gaussian elimination).
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = quad[i], [u, v] = src[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    for (let col = 0; col < 8; col++) {
      let p = col;
      for (let r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[p][col])) p = r;
      [A[col], A[p]] = [A[p], A[col]]; [b[col], b[p]] = [b[p], b[col]];
      for (let r = 0; r < 8; r++) {
        if (r === col) continue;
        const f = A[r][col] / A[col][col];
        for (let q = col; q < 8; q++) A[r][q] -= f * A[col][q];
        b[r] -= f * b[col];
      }
    }
    const m = b.map((v, i) => v / A[i][i]);
    const sdata = sctx.getImageData(0, 0, sheet.width, sheet.height).data;
    const warped = c.getImageData(0, 0, W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const w = m[6] * x + m[7] * y + 1;
        let u = (m[0] * x + m[1] * y + m[2]) / w;
        let v = (m[3] * x + m[4] * y + m[5]) / w;
        // Optional bend: shifts rows sideways in the middle of the page (curled paper).
        if (variant.bend) u += variant.bend * Math.sin((v / sheet.height) * Math.PI) * sheet.width;
        if (u < 0 || v < 0 || u >= sheet.width - 1 || v >= sheet.height - 1) continue;
        const x0 = u | 0, y0 = v | 0, tx = u - x0, ty = v - y0;
        const o = (y * W + x) * 4;
        for (let ch = 0; ch < 3; ch++) {
          const i00 = (y0 * sheet.width + x0) * 4 + ch;
          const top = sdata[i00] * (1 - tx) + sdata[i00 + 4] * tx;
          const bottom = sdata[i00 + sheet.width * 4] * (1 - tx) + sdata[i00 + sheet.width * 4 + 4] * tx;
          warped.data[o + ch] = top * (1 - ty) + bottom * ty;
        }
      }
    }
    c.putImageData(warped, 0, 0);
    if (variant.blur) {
      const copy = document.createElement('canvas');
      copy.width = W; copy.height = H;
      copy.getContext('2d').drawImage(photo, 0, 0);
      c.filter = `blur(${variant.blur}px)`;
      c.drawImage(copy, 0, 0);
      c.filter = 'none';
    }
    // Uneven light: a shadow from one side.
    const shade = c.createLinearGradient(0, 0, W, 0);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, `rgba(0,0,0,${variant.shadow})`);
    c.fillStyle = shade;
    c.fillRect(0, 0, W, H);
    const img = c.getImageData(0, 0, W, H);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (rnd() - 0.5) * variant.noise;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
    }
    c.putImageData(img, 0, 0);
    return { text, clean, photo: photo.toDataURL('image/jpeg', 0.85) };
  }, { pdfBase64, marks, variant });

  const upload = async (testid, dataUrl, name) => {
    await page.evaluate(async ({ testid, dataUrl, name }) => {
      const blob = await (await fetch(dataUrl)).blob();
      let input = null;
      for (let i = 0; i < 100 && !input; i++) { input = document.querySelector(`[data-testid=${testid}]`); if (!input) await new Promise((r) => setTimeout(r, 100)); }
      const dt = new DataTransfer();
      dt.items.add(new File([blob], name, { type: blob.type }));
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, { testid, dataUrl, name });
  };
  const saveImage = async (dataUrl, path) => {
    const p = await ctx.newPage();
    await p.setViewportSize({ width: 750, height: 1000 });
    await p.setContent(`<body style="margin:0"><img id=i src="${dataUrl}" style="width:750px;height:1000px;object-fit:contain"></body>`);
    await p.locator('#i').screenshot({ path });
    await p.close();
  };

  try {
    // 1. Workspace with 10 food boxes.
    await page.goto(`${APP}/workspaces`);
    await setLocale('en');
    await page.reload();
    await page.getByLabel('Workspace name').fill('Food bank');
    await page.getByRole('button', { name: 'Create workspace' }).click();
    await page.waitForURL(/\/w\/ws_/);
    const ws = page.url();
    await page.goto(`${ws}/inventory`);
    await page.getByRole('button', { name: 'Add item' }).first().click();
    const d = page.locator('dialog[open]');
    await d.getByLabel('Item name').fill('Food boxes');
    await d.getByLabel('Unit of measure').selectOption('box');
    await d.getByLabel('Initial quantity').fill('10');
    await d.getByRole('button', { name: 'Add item' }).click();
    await page.waitForSelector('dialog[open]', { state: 'detached' });

    // 2. Two documents from the same revision (A in English, B in Spanish), with real PDFs.
    const newDoc = async (locale) => {
      await page.goto(`${ws}/documents`);
      await page.getByRole('button', { name: 'New document' }).click();
      await page.locator('dialog[open]').getByLabel('Document language').selectOption(locale);
      await page.locator('dialog[open]').getByRole('button', { name: 'Create document' }).click();
      await page.waitForURL(/\/documents\/doc_/);
      const id = (await page.locator('[data-testid=document-id]').textContent()).trim();
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-testid=download-pdf]')]);
      await dl.saveAs(`${OUT}/document-${locale}-${id.slice(4, 12)}.pdf`);
      const b64 = await until(() => page.evaluate(async () => {
        const b = window.__blobs.at(-1);
        if (!b) return '';
        const buf = new Uint8Array(await b.arrayBuffer());
        let s = '';
        for (const x of buf) s += String.fromCharCode(x);
        return btoa(s);
      }), (v) => v.length > 0);
      return { id, b64, file: dl.suggestedFilename(), bytes: b64.length * 0.75 };
    };
    const A = await newDoc('en');
    await page.screenshot({ path: `${OUT}/01-document-print-card-en.png`, fullPage: true });
    const B = await newDoc('es');
    check('two independently identifiable documents', A.id !== B.id && /^doc_/.test(A.id), `${A.id} / ${B.id}`);
    check('real PDFs downloaded', A.bytes > 2000 && B.bytes > 2000, `${A.file} ${Math.round(A.bytes)} B, ${B.file} ${Math.round(B.bytes)} B`);

    // 3–5. Marks 7 on A and 6 on B, then simulated photos.
    await page.goto(`${ws}/scanner`);
    const photoA = await makePhoto(A.b64, [{ line: 0, field: 'withdraw', place: 1, digit: 7 }], { seed: 11, angle: 4, keystone: 0.06, blur: 0.8, noise: 14, shadow: 0.35 });
    const photoB = await makePhoto(B.b64, [{ line: 0, field: 'withdraw', place: 1, digit: 6 }], { seed: 23, angle: -7, keystone: 0.09, blur: 1, noise: 18, shadow: 0.25 });
    check('PDF A labels in English', photoA.text.includes('Withdraw') && photoA.text.includes('Received') && !photoA.text.includes('Retirar'));
    check('PDF B labels in Spanish', photoB.text.includes('Retirar') && photoB.text.includes('Recibido'));
    check('document ID printed on the PDF', photoA.text.includes(A.id), A.id);
    await saveImage(photoA.clean, `${OUT}/02-pdf-A-rendered-by-pdfjs.png`);
    await saveImage(photoA.photo, `${OUT}/03-synthetic-photo-A.jpg.png`);
    await saveImage(photoB.photo, `${OUT}/04-synthetic-photo-B.jpg.png`);

    // 6–8a. Scan A (upload, English UI).
    await upload('scan-upload', photoA.photo, 'photo-A.jpg');
    await page.waitForSelector('[data-testid=scan-document], [data-testid=scan-error]', { timeout: 20000 });
    const errA = await page.locator('[data-testid=scan-error]').textContent().catch(() => '');
    check('scan A: QR decoded and document identified', (await page.locator('[data-testid=scan-document]').count()) === 1 && (await page.locator('[data-testid=scan-document]').textContent()).includes(A.id.slice(0, 12)), errA);
    const qA = await page.locator('[data-testid=scan-quality]').getAttribute('data-quality');
    const wA = await page.locator(`.scan-field[data-field$=":withdraw"] input`).inputValue();
    const sA = await page.locator(`.scan-field[data-field$=":withdraw"]`).getAttribute('data-status');
    const addA = await page.locator(`.scan-field[data-field$=":add"]`).getAttribute('data-status');
    check('scan A: withdraw read as 7, received empty', wA === '7' && sA === 'read' && addA === 'empty', `value=${wA} status=${sA} add=${addA} quality=${qA}`);
    await page.screenshot({ path: `${OUT}/05-scan-review-A-en.png`, fullPage: true });
    await page.getByRole('button', { name: 'Submit scan' }).click();
    await page.waitForURL(/\/documents\/doc_[^/]+$/);
    check('scan A: recorded as scanned', (await page.locator('[data-testid=entry-method]').textContent()) === 'Scanned');

    // 8b. Scan B (camera input) on a 360 px phone in Spanish.
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(`${ws}/scanner`);
    await setLocale('es');
    await page.reload();
    await page.waitForSelector('[data-testid=scan-camera]', { state: 'attached' });
    await upload('scan-camera', photoB.photo, 'photo-B.jpg');
    await page.waitForSelector('[data-testid=scan-document], [data-testid=scan-error]', { timeout: 20000 });
    const errB = await page.locator('[data-testid=scan-error]').textContent().catch(() => '');
    const wB = await page.locator(`.scan-field[data-field$=":withdraw"] input`).inputValue().catch(() => '');
    const qB = await page.locator('[data-testid=scan-quality]').getAttribute('data-quality').catch(() => '');
    check('scan B: identified and read as 6 (Spanish UI, 360 px)', wB === '6', `value=${wB} quality=${qB} ${errB}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check('scan review at 360 px: no horizontal overflow', overflow === 0, String(overflow));
    await page.screenshot({ path: `${OUT}/06-scan-review-B-es-360.png`, fullPage: true });
    await page.getByRole('button', { name: 'Enviar escaneo' }).click();
    await page.waitForURL(/\/documents\/doc_[^/]+$/);
    await page.screenshot({ path: `${OUT}/07-document-scan-record-es-360.png`, fullPage: true });
    await page.setViewportSize({ width: 1280, height: 900 });
    await setLocale('en');

    // 9–10. Combined shortage of 3, inventory unchanged.
    const before = await revisionCount();
    await page.goto(`${ws}/conflicts`);
    await page.waitForSelector('.review-item');
    const text = await page.locator('.review-item').first().textContent();
    check('combined shortage of 3 detected', /13/.test(text) && /10 boxes available/.test(text) && /3 boxes short/.test(text), text.slice(0, 160));
    check('inventory still 10 before confirmation', (await page.locator('[data-testid=available]').first().textContent()).includes('10'), await page.locator('[data-testid=available]').first().textContent());
    await page.screenshot({ path: `${OUT}/08-review-shortage-en.png`, fullPage: true });

    // 11. Allocate 6 and 4.
    await page.getByLabel(new RegExp(`Allocate.*${A.id.slice(0, 12)}`)).fill('6');
    await page.getByLabel(new RegExp(`Allocate.*${B.id.slice(0, 12)}`)).fill('4');
    const result = await until(() => page.locator('[data-testid=result]').first().textContent().catch(() => ''), (v) => /→/.test(v));
    check('plan result 10 → 0', /10.*→.*0/.test(result), result);
    check('nothing committed while planning', (await revisionCount()) === before);
    await page.getByRole('button', { name: 'Review and confirm' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Confirm merge' }).click();
    await page.waitForURL(/\/history\/rev_/);
    const after = await revisionCount();
    check('12. one new revision', after === before + 1, `${before} → ${after}`);

    // 13. Provenance with scan evidence.
    await page.waitForSelector('.provenance [data-testid=entry-method]');
    const methods = await page.locator('.provenance [data-testid=entry-method]').allTextContents();
    check('13. both sources recorded as scanned', methods.filter((m) => m === 'Scanned').length === 2, methods.join(','));
    const prov = await page.locator('.provenance').allTextContents();
    check('13. original requests 7 and 6 kept with allocations 6 and 4', prov.some((p) => /7 boxes/.test(p) && /6 boxes of 7|6 of 7/.test(p)) && prov.some((p) => /6 boxes/.test(p) && /4.*of 6/.test(p)), prov.map((p) => p.slice(0, 200)).join(' || '));
    await page.locator('.provenance__scan summary').first().click();
    await page.screenshot({ path: `${OUT}/09-provenance-scan-en.png`, fullPage: true });
    await page.goto(`${ws}/inventory`);
    await page.waitForSelector('main table, main .item-name');
    const inv = await page.locator('main').textContent();
    check('12. 0 boxes left', /0 boxes/.test(inv));

    // 14. Rescans: same marks from new photos are duplicates; different marks are refused.
    const again = await makePhoto(A.b64, [{ line: 0, field: 'withdraw', place: 1, digit: 7 }], { seed: 99, angle: -3, keystone: 0.04, blur: 0.6, noise: 10, shadow: 0.15 });
    await page.goto(`${ws}/scanner`);
    await upload('scan-upload', again.photo, 'photo-A-again.jpg');
    await page.waitForSelector('[data-testid=scan-document], [data-testid=scan-error]', { timeout: 20000 });
    check('rescan A: already-received warning shown', (await page.locator('main').textContent()).includes('already received'));
    await page.getByRole('button', { name: 'Submit scan' }).click();
    const toast = await until(() => page.locator('.toasts').textContent(), (v) => v.includes('same values'));
    check('14. rescan A is a duplicate', toast.includes('same values'), toast);
    check('14. no revision written by the rescan', (await revisionCount()) === after);
    await page.screenshot({ path: `${OUT}/10-rescan-duplicate-en.png` });

    const reB = await makePhoto(B.b64, [{ line: 0, field: 'withdraw', place: 1, digit: 6 }], { seed: 5, angle: 2, keystone: 0.05, blur: 0.7, noise: 12, shadow: 0.2 });
    await page.goto(`${ws}/scanner`);
    await upload('scan-upload', reB.photo, 'photo-B-again.jpg');
    await page.waitForSelector('[data-testid=scan-document]', { timeout: 20000 });
    await page.getByRole('button', { name: 'Submit scan' }).click();
    const toastB = await until(() => page.locator('.toasts').textContent(), (v) => v.includes('same values'));
    check('14. rescan B is a duplicate', toastB.includes('same values'));

    const changed = await makePhoto(A.b64, [{ line: 0, field: 'withdraw', place: 1, digit: 8 }], { seed: 7, angle: 1, keystone: 0.03, blur: 0.6, noise: 10, shadow: 0.1 });
    await page.goto(`${ws}/scanner`);
    await upload('scan-upload', changed.photo, 'photo-A-changed.jpg');
    await page.waitForSelector('[data-testid=scan-document]', { timeout: 20000 });
    await page.getByRole('button', { name: 'Submit scan' }).click();
    const refused = await until(() => page.locator('#scan-submit-error').textContent().catch(() => ''), (v) => v.length > 0);
    check('rescan with a different value is refused', refused.includes('different content'), refused);
    check('no revision written by the refused rescan', (await revisionCount()) === after);
    await page.screenshot({ path: `${OUT}/11-rescan-mismatch-en.png`, fullPage: true });

    // An image without a PaperLoop QR code.
    await page.goto(`${ws}/scanner`);
    const blank = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 1000; const x = c.getContext('2d'); x.fillStyle = '#ddd'; x.fillRect(0, 0, 800, 1000); x.fillStyle = '#222'; x.fillRect(100, 100, 300, 80); return c.toDataURL('image/png'); });
    await upload('scan-upload', blank, 'not-a-document.png');
    const noQr = await until(() => page.locator('[data-testid=scan-error]').textContent().catch(() => ''), (v) => v.length > 0);
    check('image without a QR code is refused with a message', noQr.includes('No PaperLoop QR code'), noQr);
    await page.screenshot({ path: `${OUT}/12-no-qr-en.png` });

    // A curled page (not a plane): flagged, never read as a different number.
    const bent = await makePhoto(A.b64, [{ line: 0, field: 'withdraw', place: 1, digit: 7 }], { seed: 3, angle: 2, keystone: 0.04, blur: 0.6, noise: 10, shadow: 0.1, bend: 0.03 });
    await page.goto(`${ws}/scanner`);
    await upload('scan-upload', bent.photo, 'photo-A-bent.jpg');
    await page.waitForSelector('[data-testid=scan-document], [data-testid=scan-error]', { timeout: 20000 });
    const bentValue = await page.locator(`.scan-field[data-field$=":withdraw"] input`).inputValue().catch(() => 'n/a');
    const bentQuality = await page.locator('[data-testid=scan-quality]').getAttribute('data-quality').catch(() => 'n/a');
    check('curled page: value is 7 or left for a person, never another number', bentValue === '7' || bentValue === '' || bentValue === 'n/a', `value=${JSON.stringify(bentValue)} quality=${bentQuality}`);
    await page.screenshot({ path: `${OUT}/13-curled-page-en.png`, fullPage: true });

    check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    log.push(`ERROR ${e.message.split('\n')[0]}`);
    await page.screenshot({ path: `${OUT}/zz-error.png`, fullPage: true }).catch(() => {});
  }
  await ctx.close();
  return { log, errors: errors.slice(0, 10) };
}
