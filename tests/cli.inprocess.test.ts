import fs from 'fs';
import os from 'os';
import path from 'path';
import sharp from 'sharp';

import { createProgram } from '../src/cli';
import { smallSample } from './fixtures';

// Settings on the root aren't inherited by subcommands created before them.
const testProgram = (writeOut: (s: string) => void = () => undefined) => {
  const program = createProgram();
  for (const command of [program, ...program.commands]) {
    command.exitOverride().configureOutput({ writeErr: () => undefined, writeOut });
  }
  return program;
};

const run = async (...args: string[]) => {
  await testProgram().parseAsync(['node', 'img-resizer', ...args]);
};

describe('CLI commands (in-process)', () => {
  let tmp: string;
  let input: string;
  let log: jest.SpyInstance;
  let error: jest.SpyInstance;

  beforeAll(async () => {
    input = await smallSample();
  });

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'img-resizer-inproc-'));
    log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    process.exitCode = undefined;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exitCode = undefined;
  });

  test('resize writes the image and reports success', async () => {
    const out = path.join(tmp, 'o.jpg');
    await run('resize', input, out, '-w', '40');

    expect((await sharp(out).metadata()).width).toBe(40);
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('resized successfully'),
    );
    expect(process.exitCode).toBeUndefined();
  });

  test('a failing command sets exit code 1 and reports the error once', async () => {
    await run(
      'resize',
      path.join(tmp, 'missing.jpg'),
      path.join(tmp, 'o.jpg'),
      '-w',
      '40',
    );

    expect(process.exitCode).toBe(1);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0][0]).toMatch(/Error: Failed to process image/);
  });

  test.each([
    [
      'convert',
      () => ['convert', path.join(tmp, 'missing.jpg'), path.join(tmp, 'o.png')],
    ],
    ['compress', () => ['compress', input, path.join(tmp, 'o.jpg'), '-q', '101']],
    ['info', () => ['info', path.join(tmp, 'missing.jpg')]],
  ])('%s failures set exit code 1', async (_name, args) => {
    await run(...args());

    expect(process.exitCode).toBe(1);
    expect(error).toHaveBeenCalledTimes(1);
  });

  test('reports non-Error failures as unknown errors', async () => {
    const program = testProgram();
    jest.spyOn(fs, 'readdirSync').mockImplementation(() => {
      throw 'boom';
    });
    await program.parseAsync([
      'node',
      'x',
      'batch-resize',
      tmp,
      path.join(tmp, 'o'),
      '-w',
      '9',
    ]);

    expect(error.mock.calls[0][0]).toMatch(/batch resizing images/);
  });

  test.each(['abc', '-5', '1.5'])(
    'rejects non-integer option value %s',
    async (value) => {
      await expect(
        run('resize', input, path.join(tmp, 'o.jpg'), '-w', value),
      ).rejects.toThrow(/Must be a positive integer/);
    },
  );

  test('convert writes the format implied by the extension', async () => {
    const out = path.join(tmp, 'o.webp');
    await run('convert', input, out);

    expect((await sharp(out).metadata()).format).toBe('webp');
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('converted successfully'),
    );
  });

  test('batch-resize processes a directory', async () => {
    const inDir = path.join(tmp, 'in');
    const outDir = path.join(tmp, 'out');
    fs.mkdirSync(inDir);
    fs.copyFileSync(input, path.join(inDir, 'a.jpg'));
    await run('batch-resize', inDir, outDir, '--height', '30');

    expect((await sharp(path.join(outDir, 'a.jpg')).metadata()).height).toBe(30);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('All images resized'));
  });

  test('compress uses the given quality', async () => {
    const hi = path.join(tmp, 'hi.jpg');
    const lo = path.join(tmp, 'lo.jpg');
    await run('compress', input, hi, '-q', '95');
    await run('compress', input, lo, '-q', '10');

    expect(fs.statSync(lo).size).toBeLessThan(fs.statSync(hi).size);
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('compressed successfully'),
    );
  });

  test('compress defaults to quality 80', async () => {
    const def = path.join(tmp, 'def.jpg');
    const q80 = path.join(tmp, 'q80.jpg');
    await run('compress', input, def);
    await run('compress', input, q80, '-q', '80');

    expect(fs.readFileSync(def).equals(fs.readFileSync(q80))).toBe(true);
  });

  test('info prints the image metadata', async () => {
    await run('info', input);

    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('Image Info'),
      expect.objectContaining({ format: 'jpeg', width: 320 }),
    );
  });

  test('--version prints the package.json version', async () => {
    const { version } = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'),
    );
    let out = '';
    const program = testProgram((s) => (out += s));

    await expect(
      program.parseAsync(['node', 'x', '--version']),
    ).rejects.toMatchObject({
      code: 'commander.version',
    });
    expect(out.trim()).toBe(version);
  });
});
