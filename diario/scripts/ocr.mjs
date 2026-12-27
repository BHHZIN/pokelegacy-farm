// Bundle the Portuguese model, worker and both LSTM cores with the desktop app.
// Use the Tesseract installation's own dependencies, even in a non-hoisted install.
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const root = dirname(require.resolve('tesseract.js/package.json'));
const core = dirname(createRequire(join(root, 'package.json')).resolve('tesseract.js-core/package.json'));
const model = dirname(require.resolve('@tesseract.js-data/por'));
const target = fileURLToPath(new URL('../public/ocr/', import.meta.url));
await mkdir(target, { recursive: true });

async function bundle(name, bytes) {
  const file = join(target, name);
  const existing = await readFile(file).catch((err) => {
    if (err.code !== 'ENOENT') throw err;
  });
  if (!existing?.equals(bytes)) await writeFile(file, bytes);
}

for (const name of ['worker.min.js', 'worker.min.js.LICENSE.txt']) {
  await bundle(name, await readFile(join(root, 'dist', name)));
}
for (const mode of ['lstm', 'simd-lstm']) {
  const file = 'tesseract-core-' + mode + '.wasm.js';
  await bundle(file, await readFile(join(core, file)));
}
const compressed = await readFile(join(model, '4.0.0_best_int', 'por.traineddata.gz'));
await bundle('por.traineddata', gunzipSync(compressed));
await bundle('tesseract.LICENSE.txt', await readFile(join(root, 'LICENSE.md')));
await bundle('core.LICENSE.txt', await readFile(join(core, 'LICENSE')));
await bundle('por.NOTICE.txt', Buffer.from(
  'Portuguese model · @tesseract.js-data/por 4.0.0_best_int\n' +
  'Tesseract trained data · https://github.com/tesseract-ocr/tessdata_fast · Apache-2.0 (core.LICENSE.txt)\n' +
  'Packaging · https://github.com/naptha/tessdata · MIT\n'
));
