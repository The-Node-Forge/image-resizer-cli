import {
  batchResize,
  compressImage,
  convertImage,
  getImageInfo,
  resizeImage,
} from '@the-node-forge/image-resizer-cli';

const done: Promise<void>[] = [
  resizeImage('in.jpg', 'out.jpg', 100),
  resizeImage('in.jpg', 'out.jpg', undefined, 50),
  convertImage('in.jpg', 'out.png'),
  batchResize('in', 'out', 100, 100),
  compressImage('in.jpg', 'out.webp', 80),
];
const info: Promise<object> = getImageInfo('in.jpg');
void done;
void info;
