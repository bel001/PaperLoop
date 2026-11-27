// Re-invokes the pnpm executable that is running the current package script.
//
// Root scripts call this helper instead of `pnpm` because running pnpm through
// `corepack pnpm` does not put a `pnpm` command on PATH. pnpm exposes its own
// entry point in `npm_execpath`, which works for Corepack and standalone installs.
// See docs/decisions/0002-pnpm-via-corepack.md.
import { spawn } from 'node:child_process';
import { extname } from 'node:path';
import process from 'node:process';

const PREFIX = '[scripts/pnpm.mjs]';
const JS_ENTRY_EXTENSIONS = new Set(['.js', '.cjs', '.mjs']);

const pnpmEntry = process.env.npm_execpath;

if (!pnpmEntry) {
  console.error(
    `${PREFIX} npm_execpath is not set. Run root scripts through pnpm, for example: corepack pnpm validate`,
  );
  process.exit(1);
}

const args = process.argv.slice(2);
const isJsEntry = JS_ENTRY_EXTENSIONS.has(extname(pnpmEntry).toLowerCase());
const command = isJsEntry ? process.execPath : pnpmEntry;
const commandArgs = isJsEntry ? [pnpmEntry, ...args] : args;

const child = spawn(command, commandArgs, {
  stdio: 'inherit',
  shell: false,
  env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
});

child.on('error', (error) => {
  console.error(`${PREFIX} Failed to start "${command}": ${error.message}`);
  process.exitCode = 1;
});

child.on('exit', (code, signal) => {
  if (signal) {
    console.error(`${PREFIX} pnpm was terminated by ${signal}`);
    process.exitCode = 1;
    return;
  }
  process.exitCode = code ?? 1;
});

// Ctrl+C reaches the child directly through the shared terminal. Keep this
// process alive until the child exits so its exit code is preserved.
process.on('SIGINT', () => {});
for (const signal of /** @type {const} */ (['SIGTERM', 'SIGHUP'])) {
  process.on(signal, () => {
    child.kill(signal);
  });
}
