// Uji peramban (Chrome sungguhan lewat playwright-core) terhadap backend dan situs yang
// dinyalakan oleh run.mjs. Tiap tes memeriksa juga bahwa tidak ada pelanggaran CSP atau
// galat skrip di konsol. Tes berjalan berurutan.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright-core";

const API = process.env.E2E_API, WEB = process.env.E2E_WEB, TMP = process.env.E2E_TMP;
const ADMIN = { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD };
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const here = dirname(fileURLToPath(import.meta.url));
const PASSWORD = "kata-sandi-e2e-123";
// Awalan jalur situs ("" di akar domain, "/Mango-frontend" di situs proyek), dari URL dasar uji.
const BASE = new URL(WEB).pathname.replace(/\/+$/, "");
const uid = () => randomBytes(3).toString("hex");

let browser;
const issues = [];

before(async () => {
  mkdirSync(resolve(TMP, "shots"), { recursive: true });
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
});
after(async () => { await browser?.close(); });

// ── Pembantu ──
async function api(path, { method = "GET", body, token } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

// Satu akun hanya boleh aktif di dua perangkat, dan login berikutnya mengeluarkan sesi yang paling lama tidak dipakai. Karena
// itu login lewat API dipakai ulang selama sesinya masih hidup; bila tidak, uji yang berkali-kali
// "masuk" akan mengeluarkan halaman peramban yang sedang diujinya sendiri.
const sesiAPI = new Map();
async function loginBaru(email, password) {
  const r = await api("/login", { method: "POST", body: { email, password } });
  assert.equal(r.status, 200, "login API " + email);
  sesiAPI.set(email, r.data);
  return r.data;
}
async function login(email, password) {
  const ada = sesiAPI.get(email);
  if (ada && (await api("/me", { token: ada.token })).status === 200) return ada;
  return loginBaru(email, password);
}

async function newPage({ viewport = { width: 1280, height: 900 }, colorScheme = "light", session } = {}) {
  const context = await browser.newContext({ viewport, colorScheme, acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
  if (session) {
    await context.addInitScript(([t, u]) => {
      localStorage.setItem("mango_token", t);
      localStorage.setItem("mango_user", JSON.stringify(u));
    }, [session.token, session.user]);
  }
  const page = await context.newPage();
  page.on("console", (m) => {
    const t = m.text();
    if (/content security policy|violates the following/i.test(t)) issues.push("[CSP] " + t.slice(0, 220));
  });
  page.on("pageerror", (e) => issues.push("[galat skrip] " + e.message));
  return { context, page };
}

async function authed(user, opts = {}) {
  const s = await login(user.email, user.password);
  return newPage({ ...opts, session: { token: s.token, user: s.user } });
}

async function until(fn, label, ms = 10000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try { last = await fn(); if (last) return last; } catch { /* ulangi */ }
    await new Promise((r) => setTimeout(r, 120));
  }
  assert.fail(`batas waktu menunggu: ${label}`);
}

const shot = (page, name) => page.screenshot({ path: resolve(TMP, "shots", name + ".png"), fullPage: false });
function noIssues() { assert.deepEqual(issues.splice(0), [], "tidak boleh ada pelanggaran CSP atau galat skrip"); }

async function adminToken() { return (await login(ADMIN.email, ADMIN.password)).token; }

async function registerViaUI(page, { email, code = "" }) {
  await page.goto(WEB + "/register/");
  await page.locator("#name").waitFor();
  await page.fill("#name", "Pengurus E2E");
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.fill("#affiliation", "Universitas Uji");
  if (code) await page.fill("#invite_code", code);
  await page.click("#submit");
}

async function noLeakyText(page, label) {
  const text = await page.evaluate(() => document.body.innerText);
  assert.doesNotMatch(text, /(^|[^\p{L}\p{N}_])(null|undefined|NaN)([^\p{L}\p{N}_]|$)|\[object /u, `teks bocor di ${label}`);
}

async function noPageOverflow(page, label) {
  const w = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(w[0] <= w[1], `${label}: lebar dokumen ${w[0]} melebihi viewport ${w[1]}`);
}

async function adminReady(page) {
  await page.locator("#admin-nav header").waitFor();
  try {
    await until(async () => (await page.locator("#state").textContent()).trim() === "", "halaman admin selesai memuat");
  } catch (e) {
    const shown = (await page.locator("#state").textContent().catch(() => "(tak terbaca)")).trim();
    throw new Error(`${e.message}; url=${page.url()}; #state="${shown}"; masalah konsol=${JSON.stringify(issues.slice(-3))}`);
  }
}

const cspOf = (page) => page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");

async function buatPoksi(nama) {
  const r = await api("/admin/poksi", { method: "POST", token: await adminToken(), body: { nama } });
  assert.equal(r.status, 201, "buat Pusat Riset");
  return r.data.poksi;
}
async function buatKode(poksiId) {
  const r = await api("/admin/invite-codes", { method: "POST", token: await adminToken(), body: { poksi_id: poksiId } });
  assert.equal(r.status, 201, "buat kode undangan");
  return r.data.kode.code;
}

// Isian lengkap untuk TRL 4 dan IRL 3: TRL 1 sampai 4 dan IRL 1 sampai 3 penuh, berbukti kecuali TRL 4.
async function isianTRL4() {
  const ins = (await api("/instrumen")).data.instrumen;
  const profil = Object.fromEntries(ins.profil.filter((p) => !p.kolom).map((p) => [p.kode, p.pilihan ? "umum" : "isi " + p.label]));
  const daftar = Object.fromEntries(ins.profil.filter((p) => p.kolom).map((p) => [p.kode, { belum_ada: true, baris: [] }]));
  daftar.program = { belum_ada: false, baris: [{ nama: "Pendampingan UMKM kuliner", sumber: "Hibah internal", mulai: "2025", selesai: "2026" }] };
  const capaian = {}, bukti = {};
  for (const t of ins.trl.filter((x) => x.tingkat <= 4)) {
    for (const b of t.umum) capaian[b.kode] = 100;
    if (t.tingkat < 4) bukti["trl." + t.tingkat] = `https://contoh.id/trl-${t.tingkat}`;
  }
  for (const r of ins.irl.filter((x) => x.tingkat <= 3)) {
    for (const b of r.umum) capaian[b.kode] = 100;
    bukti["irl." + r.tingkat] = `https://contoh.id/irl-${r.tingkat}`;
  }
  return { profil, daftar, capaian, bukti };
}

const pengurus = { email: `pengurus-${uid()}@example.test`, password: PASSWORD };
const nunggu = { email: `nunggu-${uid()}@example.test`, password: PASSWORD };
let poksiA;

// ── Tes ──

test("daftar dengan kode undangan langsung membuka formulir Pusat Riset", async () => {
  poksiA = await buatPoksi("Pusat Riset Agrotek " + uid());
  const code = await buatKode(poksiA.id);
  const { context, page } = await newPage();
  await registerViaUI(page, { email: pengurus.email, code });
  await page.waitForURL(`**${BASE}/formulir/`);
  await page.locator("#bag-trl").waitFor();
  assert.match(await page.locator("#subjudul").textContent(), new RegExp(poksiA.nama));
  assert.equal(await page.locator("#bag-trl [data-capaian]").count() > 10, true, "indikator TRL-meter tampil");
  assert.match(await page.locator("#bag-trl").textContent(), /Padanan layanan dan sosial humaniora/);
  assert.equal(await page.locator('[data-capaian="trl.1.u1"] option').count(), 7, "enam pilihan dan satu pilihan kosong");
  assert.match(await page.locator('[data-capaian="trl.1.u1"] option[value="80"]').textContent(), /^e\. .+\(80%\)$/);
  assert.equal(await page.locator("#bag-irl [data-capaian^='irl.1.']").count() > 4, true, "indikator IRL 1 tampil");
  assert.equal(await page.locator('[data-bukti="irl.1"]').count(), 1, "bukti IRL per tingkat");
  assert.match(await page.locator("#bag-aturan").textContent(), /Penetapan TRL, IRL, dan CRL.*Afektivitas dan empati-ta’awun/s);
  assert.match(await page.locator("#bag-trl").textContent(), /Contoh bukti: /, "contoh bukti indikator tampil");
  assert.doesNotMatch(await page.locator("#bag-irl").textContent(), /Katsinov/, "bagian Katsinov sudah dihapus");
  assert.equal(await page.locator("[data-jawaban], [data-dokumen], [data-capaian^='pin.']").count(), 0, "pertanyaan zona, dokumen gate, dan profil inovasi sudah dihapus");
  for (const k of ["program", "produk", "mitra_luar", "poksi_mitra", "prototipe", "komersialisasi"]) {
    assert.equal(await page.locator(`#bag-modalitas [data-daftar="${k}"]`).count(), 1, `modalitas ${k} tampil`);
  }
  assert.equal(await page.locator('#bag-identitas [data-profil="jalur"]').count(), 1, "jalur di identitas");
  await page.locator('[data-daftar="prototipe"]').scrollIntoViewIfNeeded();
  await shot(page, "formulir-modalitas");
  await page.locator('[data-capaian="trl.1.u1"]').scrollIntoViewIfNeeded();
  await shot(page, "formulir-trl");
  await page.locator('[data-capaian="irl.1.u1"]').scrollIntoViewIfNeeded();
  await shot(page, "formulir-irl");
  await noLeakyText(page, "formulir");
  noIssues();
  await context.close();
});

test("formulir: simpan draf, kirim yang belum lengkap ditolak, kirim lengkap menghasilkan TRL dan IRL di rapor", async () => {
  const { context, page } = await authed(pengurus);
  await page.goto(WEB + "/formulir/");
  await page.locator("#bag-trl").waitFor();
  await page.locator('[data-profil="nama_poksi"]').fill("Pusat Riset Uji");
  await page.locator('[data-capaian="trl.1.u1"]').selectOption("100");
  assert.match(await page.locator("#simpan-status").textContent(), /belum disimpan/);
  await page.click("#btn-simpan");
  await until(async () => /Terakhir disimpan/.test(await page.locator("#simpan-status").textContent()), "draf tersimpan");
  await page.reload();
  await page.locator("#bag-trl").waitFor();
  assert.equal(await page.locator('[data-capaian="trl.1.u1"]').inputValue(), "100", "capaian tersimpan");
  assert.equal(await page.locator('[data-profil="nama_poksi"]').inputValue(), "Pusat Riset Uji", "profil tersimpan");

  // Cabang jalur: layanan dan sosial humaniora menyembunyikan daftar teknologi dan produk; isiannya tidak disimpan.
  assert.equal(await page.locator('#bag-trl [data-jalur="umum"]:visible').count() > 0, true, "tanpa jalur semua daftar tampil");
  await page.locator('[data-profil="jalur"]').selectOption("padanan");
  assert.equal(await page.locator('#form [data-jalur="umum"]:visible').count(), 0, "daftar umum tersembunyi");
  assert.equal(await page.locator('#bag-irl [data-jalur="padanan"]:visible').count() > 0, true, "daftar padanan tampil");
  assert.equal(await page.locator('[data-capaian="trl.1.u1"]').isVisible(), false, "indikator umum tersembunyi");
  await page.locator('[data-capaian="trl.1.s1"]').selectOption("80");
  await page.locator("#bag-identitas").scrollIntoViewIfNeeded();
  await shot(page, "formulir-jalur-padanan");
  await page.click("#btn-simpan");
  await until(async () => /Terakhir disimpan/.test(await page.locator("#simpan-status").textContent()), "draf jalur tersimpan");
  await page.reload();
  await page.locator("#bag-trl").waitFor();
  assert.equal(await page.locator('[data-profil="jalur"]').inputValue(), "padanan", "jalur tersimpan");
  assert.equal(await page.locator('[data-capaian="trl.1.s1"]').inputValue(), "80", "capaian padanan tersimpan");
  assert.equal(await page.locator('[data-capaian="trl.1.u1"]').inputValue(), "", "capaian umum yang tersembunyi tidak disimpan");
  assert.equal(await page.locator('[data-capaian="trl.1.u1"]').isVisible(), false, "cabang diterapkan setelah dimuat ulang");
  await page.locator('[data-profil="jalur"]').selectOption("keduanya");
  assert.equal(await page.locator('[data-capaian="trl.1.u1"]').isVisible(), true, "keduanya menampilkan semua daftar");

  // Baris berulang di Bagian A: dua program, satu baris dihapus lalu ditambah lagi; mitra luar dicentang Belum ada.
  const program = page.locator('[data-daftar="program"]');
  await program.locator('[data-baris] [data-kolom="nama"]').first().fill("Pendampingan UMKM kuliner");
  await program.locator('[data-baris] [data-kolom="sumber"]').first().fill("Hibah internal");
  await program.locator('[data-baris] [data-kolom="mulai"]').first().fill("2025");
  await program.locator('[data-baris] [data-kolom="selesai"]').first().fill("2026");
  await program.getByRole("button", { name: "Tambah baris" }).click();
  await program.locator('[data-baris] [data-kolom="nama"]').nth(1).fill("Dihapus");
  await program.getByRole("button", { name: "Hapus baris Program yang sedang berjalan" }).nth(1).click();
  assert.equal(await program.locator("[data-baris]").count(), 1, "baris terhapus");
  await program.getByRole("button", { name: "Tambah baris" }).click();
  await program.locator('[data-baris] [data-kolom="nama"]').nth(1).fill("Pelatihan pencatatan kas");
  const mitra = page.locator('[data-daftar="mitra_luar"]');
  await mitra.getByLabel("Belum ada").check();
  assert.equal(await mitra.locator("[data-baris]").first().isVisible(), false, "Belum ada menyembunyikan baris");
  await program.scrollIntoViewIfNeeded();
  await shot(page, "formulir-baris-program");
  await page.click("#btn-simpan");
  await until(async () => /Terakhir disimpan/.test(await page.locator("#simpan-status").textContent()), "draf baris tersimpan");
  await page.reload();
  await page.locator("#bag-trl").waitFor();
  assert.equal(await program.locator("[data-baris]").count(), 2, "dua baris program tersimpan");
  assert.equal(await program.locator('[data-kolom="nama"]').nth(1).inputValue(), "Pelatihan pencatatan kas");
  assert.equal(await program.locator('[data-kolom="mulai"]').first().inputValue(), "2025");
  assert.equal(await mitra.getByLabel("Belum ada").isChecked(), true, "centang Belum ada tersimpan");
  assert.equal(await mitra.locator("[data-baris]").first().isVisible(), false);
  assert.match(await page.locator("#simpan-status").textContent(), /Terakhir disimpan/, "memuat ulang tidak menandai perubahan");
  assert.equal(await program.locator('[data-kolom="nama"]').first().isVisible(), false, "baris lengkap dimuat terlipat");
  assert.equal(await program.locator('[data-kolom="nama"]').nth(1).isVisible(), true, "baris belum lengkap dimuat terbuka");
  assert.match(await program.locator("summary").first().textContent(), /Pendampingan UMKM kuliner, Hibah internal, 2025, 2026/);
  await program.scrollIntoViewIfNeeded();
  await shot(page, "formulir-baris-terlipat");

  await page.click("#btn-kirim");
  await page.locator("#masalah:not(.hidden)").waitFor();
  assert.doesNotMatch(await page.locator("#masalah").textContent(), /Bukti untuk/, "bukti opsional tidak menahan pengiriman");
  assert.match(await page.locator("#masalah").textContent(), /Program yang sedang berjalan baris 2 belum lengkap/);
  assert.match(await page.locator("#masalah").textContent(), /Produk atau layanan yang sudah ada belum diisi/);

  const s = await login(pengurus.email, pengurus.password);
  assert.equal((await api("/asesmen/saya", { method: "PUT", token: s.token, body: await isianTRL4() })).status, 200);
  await page.reload();
  await page.locator("#bag-trl").waitFor();
  await page.click("#btn-kirim");
  await page.waitForURL(`**${BASE}/rapor/`);
  await page.locator("#hasil").getByText("Menunggu penetapan").first().waitFor();
  const rapor = await page.locator("#hasil").textContent();
  assert.match(rapor, /TRL4diisi Pusat Riset, menunggu pemeriksaan ACC/);
  assert.match(rapor, /IRL3diisi Pusat Riset, menunggu pemeriksaan ACC/);
  assert.doesNotMatch(rapor, /Gate \d|Katsinov|Profil kesiapan inovasi/, "rapor tanpa gate hitung, Katsinov, dan profil inovasi");
  assert.match(rapor, /Bukti belum ada untuk 1 isian/, "TRL 4 tanpa bukti ditandai");
  assert.match(rapor, /TRL 4\./);
  assert.match(await page.locator("#masukan").textContent(), /belum memberikan masukan/);
  await noLeakyText(page, "rapor");
  await shot(page, "rapor-menunggu");
  noIssues();
  await context.close();
});

test("ACC: rekap, penetapan CRL, dan masukan yang tampil di rapor Pusat Riset", async () => {
  const { context, page } = await authed(ADMIN);
  await page.goto(WEB + "/admin/crl/");
  await adminReady(page);
  const baris = page.locator("tr", { hasText: poksiA.nama });
  await baris.waitFor();
  assert.match(await baris.textContent(), /Belum ditetapkan/);
  await baris.getByRole("link", { name: poksiA.nama }).click();
  await page.waitForURL(`**${BASE}/admin/crl-detail/**`);
  await adminReady(page);
  assert.match(await page.locator("#content").textContent(), /Bukti belum ada untuk 1 isian/, "penanda bukti tampil di panel ACC");
  assert.equal(await page.locator("#p-trl").inputValue(), "4", "TRL terverifikasi bawaan dari isian Pusat Riset");
  await page.locator("#p-trl").selectOption("3");
  await page.locator("#p-catatan").fill("Bukti TRL 4 belum menunjukkan uji laboratorium.");
  await page.locator("#p-dim-kesediaan").fill("Bersedia berbagi alat uji dengan Pusat Riset lain.");
  await page.locator("#p-crl").selectOption("1");
  await page.getByRole("button", { name: "Simpan penetapan" }).click();
  await until(async () => /Terakhir ditetapkan oleh/.test(await page.locator("#content").textContent()), "penetapan tersimpan");
  assert.match(await page.locator("#utama").textContent(), /CRL 1.*TRL terverifikasi3diisi Pusat Riset: 4/s);
  assert.match(await page.locator("#utama").textContent(), /Bersedia berbagi alat uji/, "pertimbangan dimensi tampil di panel ACC");
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "admin-penetapan");
  await page.locator("#m-kekuatan").fill("Dasar riset hulu kokoh");
  await page.locator("#m-kematangan").selectOption("Berkembang");
  await page.getByRole("button", { name: "Simpan masukan" }).click();
  await until(async () => /Terakhir disimpan oleh/.test(await page.locator("#content").textContent()), "masukan tersimpan");
  await shot(page, "admin-crl-detail");
  await page.locator("summary", { hasText: "IRL-meter" }).click();
  await page.getByText("IRL 1. Gagasan dan peluang inovasi teridentifikasi", { exact: false }).first().scrollIntoViewIfNeeded();
  await shot(page, "admin-isian-irl");
  await page.locator("summary", { hasText: "Identitas dan modalitas Pusat Riset" }).click();
  const tabelProgram = page.locator("table", { has: page.locator("caption", { hasText: "Program yang sedang berjalan" }) });
  assert.match(await tabelProgram.textContent(), /Pendampingan UMKM kuliner.*Hibah internal.*2025.*2026/, "baris program tampil di panel ACC");
  assert.match(await page.locator("#h-profil").locator("xpath=ancestor::details").textContent(), /Belum ada/, "butir Belum ada tampil");
  await tabelProgram.scrollIntoViewIfNeeded();
  await shot(page, "admin-profil-daftar");
  noIssues();
  await context.close();

  const p = await authed(pengurus);
  await p.page.goto(WEB + "/rapor/");
  await p.page.locator("#masukan").getByText("Dasar riset hulu kokoh").waitFor();
  assert.match(await p.page.locator("#masukan").textContent(), /Berkembang/);
  const raporPR = await p.page.locator("#hasil").textContent();
  assert.match(raporPR, /CRL 1.*Lolos Gate 1 Ideasi/s, "CRL yang ditetapkan tampil di rapor");
  assert.match(raporPR, /TRL terverifikasi3diisi Pusat Riset: 4/);
  assert.match(raporPR, /Bukti TRL 4 belum menunjukkan uji laboratorium/, "catatan pemeriksaan tampil");
  assert.doesNotMatch(raporPR, /Bersedia berbagi alat uji/, "pertimbangan dimensi tidak tampil bagi Pusat Riset");
  await shot(p.page, "rapor-penetapan");
  noIssues();
  await p.context.close();
});

test("Superadmin mengangkat Dir ACC; Dir ACC hanya membuka rekap CRL, detail, masukan, dan dasbor ringkas", async () => {
  const dir = { email: `dir-${uid()}@example.test`, password: PASSWORD };
  const r = await api("/register", { method: "POST", body: { name: "Direktur E2E", email: dir.email, password: dir.password, affiliation: "ACC" } });
  assert.equal(r.status, 201, "daftar calon Dir ACC");

  const s = await authed(ADMIN);
  await s.page.goto(WEB + `/admin/users-detail/?id=${encodeURIComponent(r.data.user.id)}`);
  await adminReady(s.page);
  const ubah = s.page.getByRole("button", { name: "Ubah peran" });
  assert.equal(await ubah.isDisabled(), true, "tombol ubah peran nonaktif selama peran tidak berubah");
  await s.page.getByLabel("Peran", { exact: true }).selectOption("diracc");
  await ubah.click();
  await s.page.locator("dialog[open]").getByRole("button", { name: "Jadikan Dir ACC" }).click();
  await until(async () => /Dir ACC/.test(await s.page.locator("#h-profil").locator("xpath=..").locator("xpath=..").textContent()), "lencana Dir ACC");
  await shot(s.page, "detail-pengguna-peran");
  await s.page.goto(WEB + "/admin/dashboard/");
  await adminReady(s.page);
  assert.match(await s.page.locator("#content").textContent(), /Dir ACC.*Superadmin/s, "dasbor Superadmin menghitung kedua peran staf");
  await shot(s.page, "dasbor-superadmin");
  noIssues();
  await s.context.close();

  const { context, page } = await authed(dir);
  await page.goto(WEB + "/admin/crl/");
  await adminReady(page);
  const menu = (await page.locator('nav[aria-label="Menu admin"] a').allTextContents()).map((t) => t.trim());
  assert.deepEqual(menu, ["Rekap CRL", "Dasbor"], "menu Dir ACC");
  assert.match(await page.locator("#admin-menu").textContent(), /Dir ACC/, "label peran di menu");
  await page.locator("tr", { hasText: poksiA.nama }).getByRole("link", { name: poksiA.nama }).click();
  await page.waitForURL(`**${BASE}/admin/crl-detail/**`);
  await adminReady(page);
  await page.getByRole("button", { name: "Simpan masukan" }).waitFor();
  await page.getByRole("button", { name: "Simpan penetapan" }).waitFor();

  await page.goto(WEB + "/admin/users/");
  await page.waitForURL(`**${BASE}/admin/crl/`);
  await page.goto(WEB + "/admin/dashboard/");
  await adminReady(page);
  const isi = await page.locator("#content").textContent();
  assert.match(isi, /Formulir Pusat Riset/);
  assert.doesNotMatch(isi, /Pendaftar terbaru|Kelola kode undangan/, "dasbor Dir ACC tanpa data akun");
  await noLeakyText(page, "dasbor Dir ACC");
  await shot(page, "dasbor-dir-acc");
  noIssues();
  await context.close();
});

test("daftar tanpa kode menunggu ACC; ACC menautkan lewat dialog lalu formulir terbuka", async () => {
  const { context, page } = await newPage();
  await registerViaUI(page, { email: nunggu.email });
  await page.waitForURL(`**${BASE}/pending-approval/`);
  await until(async () => /menunggu ACC/i.test(await page.locator("#message").textContent()), "pesan menunggu ACC");
  await context.close();

  const a = await authed(ADMIN);
  await a.page.goto(WEB + "/admin/enrollments/?status=pending");
  await adminReady(a.page);
  await a.page.getByRole("button", { name: "Tautkan Pengurus E2E" }).first().click();
  await a.page.locator("dialog[open]").waitFor();
  await a.page.locator("#pilih-poksi").selectOption(poksiA.id);
  await a.page.locator("dialog[open]").getByRole("button", { name: "Tautkan" }).click();
  await a.page.locator("dialog[open]").waitFor({ state: "detached" });
  noIssues();
  await a.context.close();

  const u = await authed(nunggu);
  await u.page.goto(WEB + "/formulir/");
  await u.page.locator("#bag-trl").waitFor();
  assert.match(await u.page.locator("#subjudul").textContent(), new RegExp(poksiA.nama));
  noIssues();
  await u.context.close();
});

test("CSP ketat dan tanpa pihak ketiga di semua halaman", async () => {
  for (const [label, make, path] of [
    ["landing", () => newPage(), "/"], ["masuk", () => newPage(), "/login/"], ["daftar", () => newPage(), "/register/"],
    ["lupa kata sandi", () => newPage(), "/forgot-password/"], ["formulir", () => authed(pengurus), "/formulir/"],
    ["rapor", () => authed(pengurus), "/rapor/"], ["rekap CRL", () => authed(ADMIN), "/admin/crl/"],
  ]) {
    const { context, page } = await make();
    let luar = false;
    context.on("request", (r) => { if (!r.url().startsWith(WEB) && !r.url().startsWith(API) && !r.url().startsWith("data:")) luar = true; });
    await page.goto(WEB + path);
    await page.waitForLoadState("networkidle");
    assert.doesNotMatch(await cspOf(page), /frame-src|unsafe-inline|unsafe-eval/, `CSP ketat di halaman ${label}`);
    assert.equal(luar, false, `tidak ada permintaan ke pihak ketiga di halaman ${label}`);
    await context.close();
  }
  noIssues();
});

test("ponsel: formulir dan panel ACC tidak bergulir ke samping", async () => {
  const u = await authed(pengurus, { viewport: { width: 375, height: 800 } });
  for (const path of ["/formulir/", "/rapor/"]) {
    await u.page.goto(WEB + path);
    await u.page.waitForLoadState("networkidle");
    await noPageOverflow(u.page, path);
  }
  await shot(u.page, "rapor-ponsel");
  await u.context.close();
  const a = await authed(ADMIN, { viewport: { width: 375, height: 800 } });
  for (const path of ["/admin/crl/", "/admin/poksi/", "/admin/dashboard/", "/admin/enrollments/?status=all", "/admin/invite-codes/"]) {
    await a.page.goto(WEB + path);
    await adminReady(a.page);
    await noPageOverflow(a.page, path);
    await noLeakyText(a.page, path);
  }
  noIssues();
  await a.context.close();
});

for (const scheme of ["light", "dark"]) {
  test(`aksesibilitas (axe) tanpa pelanggaran: tema ${scheme}`, async () => {
    const problems = [];
    const periksa = async (page, label) => {
      const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      for (const v of res.violations) problems.push(`${label} [${v.impact}] ${v.id}: ${v.help} -> ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
    };
    for (const [path, who] of [["/", null], ["/login/", null], ["/register/", null], ["/formulir/", pengurus], ["/rapor/", pengurus], ["/profile/", pengurus]]) {
      const { context, page } = who ? await authed(who, { colorScheme: scheme }) : await newPage({ colorScheme: scheme });
      await page.goto(WEB + path);
      await page.waitForLoadState("networkidle");
      if (path === "/formulir/") await page.locator("#bag-trl").waitFor();
      await periksa(page, path);
      await context.close();
    }
    const detail = (await api("/admin/crl", { token: await adminToken() })).data.rekap.find((r) => r.poksi.id === poksiA.id).asesmen_id;
    for (const path of ["/admin/crl/", `/admin/crl-detail/?id=${detail}`, "/admin/poksi/", "/admin/dashboard/", "/admin/enrollments/?status=all", "/admin/invite-codes/"]) {
      const { context, page } = await authed(ADMIN, { colorScheme: scheme });
      await page.goto(WEB + path);
      await adminReady(page);
      await periksa(page, path);
      if (path === "/admin/invite-codes/") {
        await page.getByRole("button", { name: "Buat kode" }).click();
        await page.locator("dialog[open]").waitFor();
        await until(() => page.evaluate(() => getComputedStyle(document.querySelector("dialog[open]")).opacity === "1"), "dialog selesai bertransisi");
        await periksa(page, path + " (dialog terbuka)");
        await page.keyboard.press("Escape");
      }
      await context.close();
    }
    assert.deepEqual(problems, [], "pelanggaran axe");
    noIssues();
  });
}
