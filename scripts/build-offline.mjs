import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const projectDir = fileURLToPath(new URL('../', import.meta.url));
const distDir = path.join(projectDir, 'dist');
const indexPath = path.join(distDir, 'index.html');
let html = await readFile(indexPath, 'utf8');

const scriptMatch = html.match(/<script type="module" crossorigin src="([^"]+)"><\/script>/);
const styleMatch = html.match(/<link rel="stylesheet" crossorigin href="([^"]+)">/);
if (!scriptMatch || !styleMatch) {
  throw new Error('Die gebauten Skript- oder CSS-Verweise wurden nicht gefunden.');
}

const [javascript, css, model, poster] = await Promise.all([
  readFile(path.join(distDir, scriptMatch[1]), 'utf8'),
  readFile(path.join(distDir, styleMatch[1]), 'utf8'),
  readFile(path.join(projectDir, 'public/models/model.glb')),
  readFile(path.join(projectDir, 'public/models/vorschau.png')),
]);

const embeddedModel = `<script>window.__KATHEDRALE_GLB_BASE64__="${model.toString('base64')}";</script>`;
const inlineScript = `<script type="module">\n${javascript.replace(/<\/script/gi, '<\\/script')}\n</script>`;
html = html.replace(scriptMatch[0], `${embeddedModel}\n${inlineScript}`);
html = html.replace(styleMatch[0], `<style>\n${css}\n</style>`);
html = html.replace('src="./models/vorschau.png"', `src="data:image/png;base64,${poster.toString('base64')}"`);

await Promise.all([
  writeFile(indexPath, html),
  writeFile(path.join(projectDir, 'index.html'), html),
]);
console.log(`Offline-fähige index.html in Hauptordner und dist erstellt: ${(Buffer.byteLength(html) / 1_000_000).toFixed(2)} MB`);
