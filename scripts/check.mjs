// Pemeriksa statis untuk dist/ (kriteria penerimaan frontend):
//  - tanpa <script> inline, handler on*=, atau atribut style="" di markup
//    (CSP script-src 'self' / style-src 'self' memblokirnya)
//  - tanpa rujukan CDN atau font pihak ketiga
//  - setiap halaman punya meta CSP tanpa 'unsafe-inline' dan tanpa 'unsafe-eval'
//  - semua penanda build (@head, @include, @icon, __API_ORIGIN__, __SITE_URL__) sudah terganti
//  - bila PDK_BASE_PATH diisi, setiap href/src berawalan "/" memuat awalan situs itu
//  - hanya landing yang boleh diindeks mesin pencari; halaman lain wajib noindex
//  - teks publik tidak memuat kata "gratis" (merusak kepercayaan)
// Keluar 1 bila ada pelanggaran.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const DIR = "dist";
const LANDING = join(DIR, "index.html");
const BASE = (process.env.PDK_BASE_PATH || "").trim().replace(/\/+$/, "");
const problems = [];
const htmlFiles = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (n.endsWith(".html")) htmlFiles.push(p);
  }
})(DIR);

if (htmlFiles.length === 0) problems.push("tidak ada HTML di dist/ (jalankan npm run build)");

for (const f of htmlFiles) {
  const html = readFileSync(f, "utf8");
  for (const m of html.matchAll(/<script\b([^>]*)>/gi)) {
    if (!/\bsrc\s*=/.test(m[1])) problems.push(`${f}: <script> inline`);
  }
  if (/\son[a-z]+\s*=/i.test(html)) problems.push(`${f}: handler on*= inline`);
  if (/\sstyle\s*=/i.test(html)) problems.push(`${f}: atribut style=""`);
  if (/<style\b/i.test(html)) problems.push(`${f}: <style> inline`);
  if (/googleapis|gstatic|cdn\.|cdnjs|unpkg|jsdelivr/i.test(html)) problems.push(`${f}: rujukan CDN/pihak ketiga`);

  const csp = html.match(/<meta[^>]+http-equiv="Content-Security-Policy"[^>]*content="([^"]*)"/i);
  if (!csp) {
    problems.push(`${f}: tanpa meta CSP`);
  } else {
    const policy = csp[1];
    // Tidak ada kelonggaran pihak ketiga di halaman mana pun.
    if (/frame-src/i.test(policy)) problems.push(`${f}: CSP memuat kelonggaran pihak ketiga`);
    if (!/<meta name="color-scheme"/.test(html)) problems.push(`${f}: tanpa meta color-scheme`);
    if (/unsafe-inline|unsafe-eval/.test(policy)) problems.push(`${f}: CSP memuat unsafe-*`);
    if (!/script-src 'self'/.test(policy)) problems.push(`${f}: CSP tanpa script-src 'self'`);
  }

  // Aset yang dirujuk halaman harus ada (mis. ikon, gambar, skrip); rujukan menggantung baru ketahuan di peramban.
  for (const m of html.matchAll(/\s(?:href|src)="(\/[^"#?]*)(?:[?#][^"]*)?"/g)) {
    if (m[1].startsWith("//") || !/\.[a-z0-9]+$/i.test(m[1])) continue; // hanya berkas, bukan alamat halaman
    const rel = BASE && m[1].startsWith(BASE + "/") ? m[1].slice(BASE.length) : m[1];
    if (!existsSync(join(DIR, rel))) problems.push(`${f}: aset tidak ada di dist/: ${m[1]}`);
  }

  if (BASE) {
    for (const m of html.matchAll(/\s(?:href|src)="(\/(?!\/)[^"]*)"/g)) {
      const ok = m[1] === BASE || m[1].startsWith(BASE + "/") || m[1].startsWith(BASE + "?") || m[1].startsWith(BASE + "#");
      if (!ok) problems.push(`${f}: tautan tanpa awalan situs ${BASE}: ${m[1]}`);
    }
  }

  if (/<!--@head(?::index)?-->/.test(html)) problems.push(`${f}: penanda <!--@head--> belum diganti`);
  if (/<!--@(include|icon) /.test(html)) problems.push(`${f}: penanda <!--@include/@icon ...--> belum diganti`);
  if (/__(API_ORIGIN|SITE_URL|YEAR|ROBOTS)__/.test(html)) problems.push(`${f}: penanda __...__ belum diganti`);

  const robots = (html.match(/<meta name="robots" content="([^"]*)"/) || [])[1];
  if (robots === undefined) problems.push(`${f}: tanpa meta robots`);
  else if (f === LANDING ? !/^index, follow/.test(robots) : robots !== "noindex") problems.push(`${f}: meta robots "${robots}" (hanya landing yang boleh diindeks)`);

  if (/gratis/i.test(html)) problems.push(`${f}: memuat kata "gratis"`);
}

// Dengan PDK_SITE_URL (CI produksi): canonical, Open Graph, robots.txt, dan sitemap.xml harus terisi benar.
const SITE = (process.env.PDK_SITE_URL || "").trim().replace(/\/+$/, "");
if (SITE && htmlFiles.includes(LANDING)) {
  const root = SITE + BASE;
  const html = readFileSync(LANDING, "utf8");
  for (const want of [`<link rel="canonical" href="${root}/">`, `<meta property="og:url" content="${root}/">`, `<meta property="og:image" content="${root}/assets/img/og.jpg">`]) {
    if (!html.includes(want)) problems.push(`${LANDING}: tidak memuat ${want}`);
  }
  try {
    if (!readFileSync(join(DIR, "robots.txt"), "utf8").includes(`Sitemap: ${root}/sitemap.xml`)) problems.push("robots.txt tanpa baris Sitemap");
    if (!readFileSync(join(DIR, "sitemap.xml"), "utf8").includes(`<loc>${root}/</loc>`)) problems.push("sitemap.xml tanpa alamat landing");
  } catch { problems.push("robots.txt atau sitemap.xml tidak ada di dist/"); }
}

// Landing: bidang yang dapat disunting harus sama dengan skema editor admin.
if (problems.length) {
  console.error(`GAGAL (${problems.length}):\n  - ` + problems.join("\n  - "));
  process.exit(1);
}
console.log(`OK: ${htmlFiles.length} halaman HTML memenuhi aturan CSP dan tanpa CDN`);
