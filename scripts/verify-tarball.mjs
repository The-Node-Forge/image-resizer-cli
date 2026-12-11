/* eslint-disable no-console */
// Installs the packed tarball into an empty project, so only what consumers get from
// npm is available: devDependencies (e.g. @types/*) in this repo can't mask gaps.
// Checks: strict TypeScript for tests/package/isolated.ts under three module
// resolutions, the exports in tests/package/exports.json via import() and require(),
// and `--version` for every package.json "bin".

import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const expected = JSON.parse(
  readFileSync(path.join(root, 'tests', 'package', 'exports.json'), 'utf8'),
);
const tsc = path.join(root, 'node_modules', '.bin', 'tsc');
const dir = mkdtempSync(path.join(tmpdir(), 'tarball-consumer-'));
const env = { ...process.env, PUPPETEER_SKIP_DOWNLOAD: '1' };
const run = (cmd, args, cwd = dir) =>
  execFileSync(cmd, args, {
    cwd,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).toString();
const firstLine = (text) => `${text}`.trim().split('\n')[0];

const failures = [];
try {
  run('npm', ['pack', '--pack-destination', dir], root);
  const tarball = readdirSync(dir).find((f) => f.endsWith('.tgz'));
  writeFileSync(path.join(dir, 'package.json'), '{"type":"module","private":true}');
  run('npm', ['install', '--no-audit', '--no-fund', `./${tarball}`]);
  cpSync(
    path.join(root, 'tests', 'package', 'isolated.ts'),
    path.join(dir, 'app.ts'),
  );

  for (const [module, resolution] of [
    ['node16', 'node16'],
    ['esnext', 'bundler'],
    ['commonjs', 'node10'],
  ]) {
    try {
      run(tsc, [
        '--noEmit',
        '--strict',
        '--module',
        module,
        '--moduleResolution',
        resolution,
        'app.ts',
      ]);
    } catch (err) {
      failures.push(
        `tsc (moduleResolution ${resolution}): ${firstLine(err.stdout)}`,
      );
    }
  }

  const check = `const missing = ${JSON.stringify(expected)}.filter((n) => typeof m[n] !== 'function');
    if (missing.length) throw new Error('missing exports: ' + missing.join(', '));`;
  for (const [label, code] of [
    ['import', `import(${JSON.stringify(pkg.name)}).then((m) => { ${check} })`],
    ['require', `const m = require(${JSON.stringify(pkg.name)}); ${check}`],
  ]) {
    try {
      run('node', ['--input-type=commonjs', '-e', code]);
    } catch (err) {
      failures.push(`${label}(): ${firstLine(err.stderr)}`);
    }
  }

  for (const bin of Object.keys(pkg.bin ?? {})) {
    try {
      const out = run(path.join(dir, 'node_modules', '.bin', bin), [
        '--version',
      ]).trim();
      if (out !== pkg.version) failures.push(`${bin} --version printed "${out}"`);
    } catch (err) {
      failures.push(`${bin} --version: ${firstLine(err.stderr || err.message)}`);
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`✖ tarball verification failed (${failures.length}):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
const bins = Object.keys(pkg.bin ?? {}).length;
console.log(
  `✔ tarball verification passed (strict TS x3, import, require${bins ? `, ${bins} bin` : ''})`,
);
