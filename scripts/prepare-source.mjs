import { copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const projectDir = fileURLToPath(new URL('../', import.meta.url));
await copyFile(
  path.join(projectDir, 'src/index.template.html'),
  path.join(projectDir, 'index.html')
);
