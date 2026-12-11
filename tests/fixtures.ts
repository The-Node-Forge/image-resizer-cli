import fs from 'fs';
import os from 'os';
import path from 'path';
import sharp from 'sharp';

let small: Promise<string> | undefined;

/** sample.jpg scaled to 320px wide: same photo content, fast to encode in any format. */
export function smallSample(): Promise<string> {
  small ??= (async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'img-resizer-fixture-'));
    const out = path.join(dir, 'small.jpg');
    await sharp(path.join(__dirname, 'sample.jpg')).resize(320).toFile(out);
    return out;
  })();
  return small;
}
