import fs from 'fs';
import path from 'path';
import { styleText } from 'util';
import { Command, InvalidArgumentError } from 'commander';

import {
  resizeImage,
  convertImage,
  batchResize,
  compressImage,
  getImageInfo,
} from './resizer';

const { version } = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'),
);

function parseIntegerOption(value: string): number {
  if (!/^\d+$/.test(value)) {
    throw new InvalidArgumentError('Must be a positive integer.');
  }
  return Number(value);
}

function reportError(err: unknown): void {
  console.error(
    styleText(
      'red',
      `❌ Error: ${err instanceof Error ? err.message : 'Unknown error'}`,
      { stream: process.stderr },
    ),
  );
  process.exitCode = 1;
}

interface ResizeOptions {
  width?: number;
  height?: number;
}

interface CompressOptions {
  quality?: number;
}

export function createProgram(): Command {
  const program = new Command();

  program
    .name('img-resizer')
    .description('CLI tool for resizing images')
    .version(version);

  program
    .command('resize <input> <output>')
    .description('Resize an image')
    .option('-w, --width <number>', 'Width in pixels', parseIntegerOption)
    .option('-h, --height <number>', 'Height in pixels', parseIntegerOption)
    .action(async (input: string, output: string, options: ResizeOptions) => {
      try {
        await resizeImage(input, output, options.width, options.height);
        console.log(styleText('green', `✅ Image resized successfully!`));
      } catch (err: unknown) {
        reportError(err);
      }
    });

  program
    .command('convert <input> <output>')
    .description('Convert an image to a different format (e.g., PNG to JPG)')
    .action(async (input: string, output: string) => {
      try {
        await convertImage(input, output);
        console.log(
          styleText('green', `✅ Image converted successfully: ${output}`),
        );
      } catch (err: unknown) {
        reportError(err);
      }
    });

  program
    .command('batch-resize <inputDir> <outputDir>')
    .description('Resize all images in a directory')
    .option('-w, --width <number>', 'Width in pixels', parseIntegerOption)
    .option('-h, --height <number>', 'Height in pixels', parseIntegerOption)
    .action(async (inputDir: string, outputDir: string, options: ResizeOptions) => {
      try {
        await batchResize(inputDir, outputDir, options.width, options.height);
        console.log(styleText('green', `✅ All images resized successfully!`));
      } catch (err: unknown) {
        reportError(err);
      }
    });

  program
    .command('compress <input> <output>')
    .description('Compress an image while maintaining quality')
    .option('-q, --quality <number>', 'Quality (1-100)', parseIntegerOption)
    .action(async (input: string, output: string, options: CompressOptions) => {
      try {
        await compressImage(input, output, options.quality ?? 80);
        console.log(
          styleText('green', `✅ Image compressed successfully: ${output}`),
        );
      } catch (err: unknown) {
        reportError(err);
      }
    });

  program
    .command('info <input>')
    .description('Get metadata of an image')
    .action(async (input: string) => {
      try {
        const metadata = await getImageInfo(input);
        console.log(styleText('yellow', `📷 Image Info:`), metadata);
      } catch (err: unknown) {
        reportError(err);
      }
    });

  return program;
}
