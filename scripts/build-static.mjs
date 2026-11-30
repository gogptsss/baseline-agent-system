import { cp, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist');
const assetsOutput = path.join(output, 'assets');

await mkdir(assetsOutput, { recursive: true });
await cp(path.join(root, 'assets'), assetsOutput, { recursive: true, force: true });

// Keep local documentation and transcript links valid in the static build.
await cp(path.join(root, 'README.md'), path.join(output, 'README.md'));
const rootEntries = await readdir(root, { withFileTypes: true });
const narrationFiles = rootEntries
  .filter((entry) => entry.isFile() && entry.name.startsWith('narration_'))
  .map((entry) => entry.name);

for (const file of narrationFiles) {
  await cp(path.join(root, file), path.join(output, file));
}

console.log(`Static assets copied to dist/assets (${narrationFiles.length} narration files).`);
