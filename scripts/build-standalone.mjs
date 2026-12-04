import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file) => readFile(resolve(root, file), 'utf8');
const html = await read('dist/index.html');
const cssPath = html.match(/<link[^>]+href="(\.\/assets\/[^\"]+\.css)"[^>]*>/)?.[1];
const jsPath = html.match(/<script[^>]+src="(\.\/assets\/[^\"]+\.js)"[^>]*><\/script>/)?.[1];
if (!cssPath || !jsPath) throw new Error('Vite-Ausgabe enthält nicht genau die erwarteten CSS-/JS-Referenzen.');

const [css, js, eibi, fm, meta] = await Promise.all([
    read(`dist/${cssPath.slice(2)}`), read(`dist/${jsPath.slice(2)}`),
    read('public/eibi.csv'), read('public/fm-de.csv'), read('public/eibi-meta.json')
]);
if (js.includes('</script') || js.includes('import.meta')) throw new Error('JS-Bundle ist nicht für Inline-Ausführung geeignet.');

// Die JSON-Daten stehen im Dokument, damit file:// ohne Fetch und CORS funktioniert.
const data = JSON.stringify({ eibi, fm, season: JSON.parse(meta).season }).replaceAll('<', '\\u003c');
const standalone = html
    .replace(/<link[^>]+href="\.\/assets\/[^\"]+\.css"[^>]*>/, `<style>${css}</style>`)
    .replace(/<script[^>]+src="\.\/assets\/[^\"]+\.js"[^>]*><\/script>/,
        '')
    .replace('</body>', `<script type="application/json" id="websdr-data">${data}</script>\n<script>${js}</script>\n</body>`)
    .replace(/[ \t]+$/gm, '');

await mkdir(resolve(root, 'ready'), { recursive: true });
await writeFile(resolve(root, 'ready/index.html'), standalone);
for (const file of ['LICENSE', 'LICENSE-APACHE-2.0.txt', 'THIRD_PARTY_NOTICES.md', 'INSTALLATION.md']) {
    await copyFile(resolve(root, file), resolve(root, 'ready', file));
}
console.log(`Fertige Einzeldatei: ready/index.html (${Math.round(Buffer.byteLength(standalone) / 1024)} KiB)`);
