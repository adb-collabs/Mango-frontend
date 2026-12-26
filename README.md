# Mango: frontend

Situs statis Mango untuk GitHub Pages: Instrumen Penilaian Collaboration Readiness Level (CRL) Pusat Riset ADB
Collaboration Centre (ACC). Dibangun dengan Tailwind v4 dan Preline UI, HTML biasa dan modul ES, tanpa framework JS
dan tanpa CDN saat runtime. Datanya berasal dari API backend di repo `Mango-backend`.

## Perintah

```bash
npm install
npm run build        # dist/: HTML, CSS Tailwind, Chart.js dan font
npm run check        # aturan CSP dan tanpa CDN pada dist/
npm run dev          # build lalu sajikan dist/ di http://localhost:5173
npm run test:e2e     # uji peramban (Chrome terpasang + playwright-core)
npm run make:og      # gambar pratinjau tautan assets/img/og.jpg dari scripts/og.html
```

## Konfigurasi build

| Variabel | Fungsi |
|---|---|
| `PDK_API_ORIGIN` | Origin API backend (bawaan `http://localhost:8080`) |
| `PDK_BASE_PATH` | Awalan situs, mis. `/Mango-frontend`; kosong untuk akar domain atau domain kustom |
| `PDK_REQUIRE_API_ORIGIN` | `1` = build gagal bila origin API kosong |
| `PDK_SITE_URL` | Alamat publik situs tanpa path, mis. `https://contoh.id`. Mengisi canonical, Open Graph, `sitemap.xml`, dan baris `Sitemap` di `robots.txt`; kosong = tag beralamat absolut dibuang |

## Halaman

| Halaman | Isi |
|---|---|
| `formulir/` | Instrumen per zona hulu, tengah, dan hilir: pertanyaan, indikator TRL dan IRL dengan pilihan jawaban, dokumen gate dua jalur, kebutuhan menuju gate, daftar skema, dan aturan penetapan CRL |
| `rapor/` | CRL, TRL, IRL, jalur gate, kekurangan menuju gate berikutnya, dan masukan ACC |
| `admin/crl/`, `admin/crl-detail/` | Rekap CRL semua Pusat Riset, isian lengkap satu Pusat Riset, dan formulir masukan ACC (Dir ACC dan Superadmin) |
| `admin/dashboard/` | Dasbor; Dir ACC melihat angka formulir dan Pusat Riset saja |
| `admin/` lainnya | Pengguna dan peran, Pusat Riset, pendaftaran, dan kode undangan (Superadmin) |

Struktur instrumen diambil dari `GET /instrumen`, sehingga formulir selalu sama dengan instrumen di backend.

## Uji peramban

Uji ini menjalankan backend sungguhan: letakkan checkout repo backend di `../gocroot` dan jalankan MongoDB uji.

```bash
mongod --dbpath <folder sementara> --port 27018
npm run test:e2e
E2E_BASE_PATH=/Mango-frontend npm run test:e2e    # situs disajikan sebagai situs proyek
```

## Struktur

```
partials/             potongan HTML bersama (head dengan CSP, logo, bilah aplikasi), disisipkan saat build
assets/css/           input.css (komponen) dan themes/zafranos.css (token warna tema Preline)
assets/js/            modul bersama (session, api, auth, ui, icons, drawer, common, crl-view)
assets/js/pages/      satu modul per halaman
assets/js/admin/      komponen panel ACC (navigasi, dialog, paginasi, grafik, aksi pendaftaran)
assets/img/           lambang, ikon turunan, dan gambar pratinjau tautan
<halaman>/index.html  halaman situs
```

## Mesin pencari

Hanya landing yang boleh diindeks (`<!--@head:index-->`); semua halaman lain memakai `<!--@head-->` dan bertanda
`noindex`. `robots.txt` mengizinkan semuanya, sebab `noindex` hanya terbaca bila halamannya boleh diambil perayap.

## Konvensi

- Komponen dipakai lewat kelas semantik (`.btn`, `.card`, `.chip`, `.input`, ...) yang didefinisikan di `assets/css/input.css`.
- Ikon berasal dari `assets/js/icons.js`: `icon()` di JS dan `<!--@icon nama | kelas-->` di HTML statis.
- CSP lewat tag meta, `script-src 'self'` dan `style-src 'self'`: tanpa skrip inline dan tanpa atribut `style`.
- DOM dibangun dengan `createElement` dan `textContent`, bukan `innerHTML`.
- Tautan internal memakai `api.go()`, `api.goReplace()`, dan `api.withBase()` agar awalan situs konsisten.
- Token disimpan di localStorage dan dikirim sebagai header Bearer.

## Deploy

`.github/workflows/pages.yml` membangun, memeriksa, dan mengunggah `dist/` ke GitHub Pages.

- Aktifkan Pages dengan sumber "GitHub Actions".
- Variabel repo `API_BASE_URL`: alamat API backend tanpa path. Selama kosong, deploy dilewati.
- Base path dihitung dari nama repo; variabel repo `PAGES_BASE_PATH` menimpa (`root` = akar domain, untuk domain kustom).
- Variabel repo `SITE_URL` (opsional): alamat publik situs; mengisi canonical, Open Graph, dan sitemap.
- Origin situs harus terdaftar di `ALLOWED_ORIGINS` backend.
