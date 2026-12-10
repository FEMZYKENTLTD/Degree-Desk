import { copyFile, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { publicFiles, root } from './site-files.mjs';

// Vercel should receive only browser assets, not repository documents or tests.
const output = join(root, 'site');
await rm(output, { recursive: true, force: true });
for (const file of publicFiles) {
  const target = join(output, file);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(join(root, 'app', file), target);
}
console.log(`Built ${publicFiles.length} files into site/ with no package installation.`);
