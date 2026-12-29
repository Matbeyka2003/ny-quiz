// Худший случай: тёмный текст на самом тёмном цвете темы (пятно без прозрачности) под светлой вуалью.
import { readFileSync } from 'node:fs';
const { veil, ink, themes } = JSON.parse(readFileSync(new URL('../src/themes.json', import.meta.url)));
const lin = (c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
let failed = false;
for (const [name, t] of Object.entries(themes)) {
  const worst = Math.min(...[t.base, ...t.blobs].map((hex) =>
    (lum(rgb(hex).map((c) => c + (255 - c) * veil)) + 0.05) / (lum(rgb(ink)) + 0.05)));
  if (worst < 4.5) failed = true;
  console.log(`${name.padEnd(8)} ${worst.toFixed(2)}:1 ${worst >= 4.5 ? 'OK' : 'FAIL'}`);
}
process.exit(failed ? 1 : 0);
