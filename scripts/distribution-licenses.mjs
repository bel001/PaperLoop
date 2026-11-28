import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const licenseName = /^(licen[cs]e|copying|notice)(\..*)?$/i;

// Inventory actual emitted modules, including dev-declared Workbox runtime.
// Missing license texts fail the build rather than silently omit a package.
export function distributionLicenses({ worker = false } = {}) {
  let serverBuild = false;
  return {
    name: `paperloop-distribution-licenses${worker ? '-worker' : ''}`,
    configResolved(config) { serverBuild = !!config.build.ssr; },
    generateBundle(_options, bundle) {
      // Astro's prerendering server bundle is discarded, not distributed.
      // Its build dependencies must not be mistaken for browser runtime.
      if (this.environment?.name ? this.environment.name !== 'client' : serverBuild) return;
      const packages = new Map();
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const module of Object.keys(chunk.modules)) {
          const clean = module.split('?')[0].replaceAll('\\', '/');
          if (!clean.includes('/node_modules/') || !existsSync(clean)) continue;
          let folder = dirname(clean);
          while (!existsSync(join(folder, 'package.json'))) {
            const parent = dirname(folder);
            if (parent === folder) throw new Error('Cannot find package for emitted module');
            folder = parent;
          }
          const meta = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
          const texts = readdirSync(folder).filter((name) => licenseName.test(name)).sort();
          let license = texts.map((name) => `${name}\n${readFileSync(join(folder, name), 'utf8')}`).join('\n\n');
          // This published package includes its copyright/MIT declaration in
          // the module header, but no standalone LICENSE. Preserve that notice
          // and the standard MIT permission/warranty text, with its own author.
          if (!texts.length && meta.name === 'qrcode-generator' && meta.version === '2.0.4') {
            const header = readFileSync(join(folder, 'dist/qrcode.mjs'), 'utf8').split('\n').slice(0, 16).join('\n');
            if (!header.includes('Copyright (c) 2009 Kazuhiko Arase') || !header.includes('MIT license')) throw new Error('QR license header changed');
            const mit = readFileSync(join(ROOT, 'LICENSE'), 'utf8');
            license = `${header}\n\nCopyright (c) 2009 Kazuhiko Arase\n\n${mit.slice(mit.indexOf('Permission is hereby granted'))}`;
          }
          if (!license) throw new Error(`Missing distributed license: ${meta.name}@${meta.version}`);
          packages.set(`${meta.name}@${meta.version}`, license);
        }
      }
      const parts = [`PaperLoop — MIT\n${readFileSync(join(ROOT, 'LICENSE'), 'utf8')}`];
      for (const [name, text] of [...packages].sort(([a], [b]) => a.localeCompare(b))) parts.push(`${name}\n${text}`);
      if (!worker) {
        const fonts = resolve(ROOT, 'packages/brand/fonts');
        for (const name of readdirSync(fonts).filter((name) => name.endsWith('-OFL.txt')).sort()) parts.push(`${name}\n${readFileSync(join(fonts, name), 'utf8')}`);
        if (packages.has('dexie@4.4.7') && !packages.get('dexie@4.4.7').includes('NOTICE\n')) throw new Error('Dexie NOTICE missing');
      }
      this.emitFile({ type: 'asset', fileName: worker ? 'licenses-sw.txt' : 'licenses.txt', source: parts.join('\n\n==========\n\n') });
      if (!worker) this.emitFile({ type: 'asset', fileName: '404.html', source: '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>404</title><h1>404</h1><p>Not found / <span lang="es">No encontrado</span></p></html>' });
    },
  };
}
