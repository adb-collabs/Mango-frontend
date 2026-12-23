// Menyalin bundel pihak ketiga dari node_modules ke dist/assets/ supaya halaman
// memuatnya dari origin sendiri (tanpa CDN dan tanpa bundler).
import { cpSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const COPIES = [
  ["node_modules/chart.js/dist/chart.umd.min.js", "dist/assets/js/vendor/chart.umd.js"],
];
for (const [src, dest] of COPIES) {
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(src, dest);
  console.log(`vendor: ${src} -> ${dest}`);
}
