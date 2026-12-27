import "../common.js";
import * as api from "../api.js";
import * as auth from "../auth.js";
import { badge, formatDateTime, h, icon, mount, scrollRegion, setBusy, showFormError, toast } from "../ui.js";

// Instrumen Penilaian CRL Pusat Riset. Butir identitas dan modalitas serta indikator TRL dan IRL beserta pilihannya
// berasal dari GET /instrumen, sehingga formulir ini selalu sama dengan instrumen dokumen. Isian disimpan sebagai draf
// (PUT /asesmen/saya); TRL dan IRL self-declare dihitung di backend saat formulir dikirim (POST /asesmen/saya/kirim),
// lalu ACC memeriksa ulang dan menetapkan CRL.
const form = document.getElementById("form");
const state = document.getElementById("state");
const subjudul = document.getElementById("subjudul");
const bar = document.getElementById("bar");
const simpanStatus = document.getElementById("simpan-status");
const btnSimpan = document.getElementById("btn-simpan");
const btnKirim = document.getElementById("btn-kirim");
document.querySelector('[data-nav="formulir"]')?.setAttribute("aria-current", "page");

let ins, asesmen;
let dirty = false;
// Dideklarasikan sebelum await tingkat modul: fungsi di bawah dipanggil saat await itu masih berjalan.
let seq = 0;
const uid = (p) => `${p}-${++seq}`;

// Pilihan satu indikator: nilai yang disimpan adalah capaian (persen) dari pilihan itu.
const pilihanIndikator = (b) => [["", "Belum dipilih"], ...b.pilihan.map((p) => [String(p.capaian), `${p.huruf}. ${p.teks} (${p.capaian}%)`])];
const urlInput = (kunci) => h("input", { type: "url", class: "input", inputmode: "url", placeholder: "https://...", autocomplete: "off", data: { bukti: kunci } });

if (auth.requireLogin()) {
  try {
    const [i, a] = await Promise.all([api.get("/instrumen"), api.get("/asesmen/saya")]);
    ins = i.instrumen;
    asesmen = a.asesmen;
    subjudul.textContent = `${a.poksi_nama || "Pusat Riset"}. Isi identitas, modalitas, TRL-meter, dan IRL-meter sesuai keadaan Pusat Riset saat ini.`;
    build();
    fill(asesmen);
    paintStatus();
    form.hidden = false;
    bar.hidden = false;
  } catch (e) {
    mount(state, h("div", { role: "alert", class: "alert alert-error", text: e.message }));
  }
}

// ── Kontrol ──
function selectEl(options, attrs) {
  return h("select", { class: "select", ...attrs }, options.map(([v, t]) => h("option", { value: v, text: t })));
}
function labeled(label, control, hint) {
  const id = control.id || uid("f");
  control.id = id;
  return h("div", {}, h("label", { for: id, class: "label", text: label }), control, hint ? h("p", { class: "hint", text: hint }) : null);
}

function kartu(id, judul, ...isi) {
  return h("section", { id, class: "card card-pad", "aria-labelledby": id + "-h" },
    h("h2", { id: id + "-h", class: "font-display text-2xl font-medium tracking-tight", text: judul }), ...isi);
}

// Satu daftar indikator: setiap indikator memuat teksnya, aspek (IRL), dan pilihan jawaban.
function daftarIndikator(caption, awalan, butir, jalur) {
  return h("div", { class: "mt-4", data: { jalur } },
    h("h4", { class: "text-sm font-semibold text-muted-foreground-1", text: caption }),
    h("ol", { class: "mt-2 divide-y divide-line-2 rounded-xl border border-line-2" }, butir.map((b, i) => {
      const no = `${awalan}${i + 1}`;
      const sel = selectEl(pilihanIndikator(b), { class: "select mt-2 w-full", "aria-label": `Pilihan ${no}: ${b.teks}`, data: { capaian: b.kode } });
      return h("li", { class: "p-3" },
        h("p", { class: "text-[15px] leading-6" }, h("span", { class: "me-2 font-semibold", text: no }), b.teks,
          b.aspek ? h("span", { class: "ms-2 text-xs text-muted-foreground-1", text: `Aspek ${b.aspek.toLowerCase()}` }) : null),
        b.bukti ? h("p", { class: "mt-1 text-sm text-muted-foreground-1", text: `Contoh bukti: ${b.bukti}` }) : null,
        sel);
    })));
}

function bagianPetunjuk() {
  return kartu("bag-petunjuk", "Petunjuk pengisian",
    h("ol", { class: "mt-3 list-decimal space-y-1.5 ps-5 text-[15px] leading-7" }, ins.petunjuk.map((x) => h("li", { text: x }))),
    h("p", { class: "mt-4 text-[15px]", text: "Pilihan pada setiap indikator disusun menurut arti capaian berikut:" }),
    scrollRegion(h("div", { class: "mt-2 overflow-x-auto" }, h("table", { class: "tbl w-full" },
      h("caption", { class: "sr-only", text: "Arti capaian" }),
      h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Capaian" }), h("th", { scope: "col", text: "Arti" }))),
      h("tbody", {}, ins.arti_capaian.map((a) => h("tr", {}, h("td", { class: "whitespace-nowrap", text: `${a.capaian}%` }), h("td", { text: a.arti })))))), "Arti capaian"));
}

function bagianAturan() {
  const A = ins.aturan;
  const tabel = (judul, kolom, baris) => scrollRegion(h("div", { class: "mt-3 overflow-x-auto" }, h("table", { class: "tbl w-full" },
    h("caption", { class: "sr-only", text: judul }),
    h("thead", {}, h("tr", {}, kolom.map((c) => h("th", { scope: "col", text: c })))),
    h("tbody", {}, baris.map((r) => h("tr", {}, r.map((c) => h("td", { class: "align-top", text: c }))))))), judul);
  return kartu("bag-aturan", `Bagian E. ${A.judul}`,
    h("h3", { class: "mt-4 text-lg font-semibold", text: "Tingkat TRL dan IRL" }),
    h("p", { class: "mt-2 text-[15px] leading-7", text: A.pengantar }),
    tabel("Tingkat tercapai", ["Tingkat TRL atau IRL", "Tercapai bila"], A.tingkat),
    h("p", { class: "mt-3 text-[15px] leading-7", text: A.tingkat_penutup }),
    h("h3", { class: "mt-6 text-lg font-semibold", text: "Penetapan CRL oleh ACC" }),
    h("p", { class: "mt-2 text-[15px] leading-7", text: A.penetapan }),
    tabel("Empat dimensi kesiapan kolaborasi", ["Dimensi", "Arti", "Sumber pertimbangan"], ins.dimensi.map((d) => [d.nama, d.arti, d.sumber])),
    tabel("Tingkat CRL", ["Tingkat", "Arti", "Keterangan", "Acuan TRL dan IRL"], ins.crl.map((c) => [c.kode, c.arti, c.keterangan, c.acuan])),
    h("p", { class: "mt-3 text-[15px] leading-7", text: A.penutup }),
    h("p", { class: "mt-4 text-xs leading-5 text-muted-foreground-1", text: ins.sumber }));
}

// Butir profil berbentuk baris berulang (program, produk atau layanan, mitra luar, Pusat Riset lain): satu baris per
// entri dengan kolom dari instrumen, tombol tambah dan hapus baris, serta centang "Belum ada".
function barisDaftar(p, isi = {}) {
  // Satu baris = lipatan: ringkasan isian di bilah lipatan, kolom tersusun ke bawah di dalamnya. Baris baru atau
  // belum lengkap terbuka; baris lengkap yang dimuat tertutup.
  const lengkap = p.kolom.every((c) => isi[c.kode]);
  const ringkas = h("span", { class: "min-w-0 truncate font-medium" });
  const kolom = p.kolom.map((c) => {
    const ctl = c.pilihan
      ? selectEl([["", "Belum dipilih"], ...c.pilihan.map((x) => [x.nilai, x.teks])], { data: { kolom: c.kode } })
      : h("input", { type: "text", class: "input", autocomplete: "off", data: { kolom: c.kode },
        ...(c.jenis === "tahun" ? { inputmode: "numeric", maxlength: "4" } : {}) });
    ctl.value = isi[c.kode] || "";
    return labeled(c.label, ctl);
  });
  const sel = h("div", { class: "fold my-0", data: { baris: "" } });
  const perbarui = () => {
    const nilai = [...sel.querySelectorAll("[data-kolom]")].map((el) => el.value.trim()).filter(Boolean);
    ringkas.textContent = nilai.length ? nilai.join(", ") : "Baris baru";
  };
  const hapus = h("button", { type: "button", class: "btn btn-ghost btn-sm", text: "Hapus baris", on: { click: () => {
    const wadah = sel.parentElement;
    sel.remove();
    if (!wadah.children.length) wadah.append(barisDaftar(p));
    tandaiBerubah();
  } } });
  hapus.setAttribute("aria-label", `Hapus baris ${p.label}`);
  sel.append(h("details", { open: lengkap ? null : true, on: { input: perbarui, change: perbarui } },
    h("summary", {}, ringkas, icon("chevron-down", "fold-chevron")),
    h("div", { class: "fold-body space-y-3" }, kolom, h("div", { class: "flex justify-end" }, hapus))));
  perbarui();
  return sel;
}

function daftarProfil(p) {
  const wadah = h("div", { class: "mt-3 flex flex-col gap-3", data: { barisWadah: p.kode } }, barisDaftar(p));
  const tambah = h("button", { type: "button", class: "btn btn-outline btn-sm mt-3", text: "Tambah baris", on: { click: () => {
    const b = barisDaftar(p);
    wadah.append(b);
    b.querySelector("input, select")?.focus();
    tandaiBerubah();
  } } });
  const belum = h("input", { type: "checkbox", class: "size-4 accent-primary", id: uid("belum"), data: { belumAda: p.kode } });
  const atur = () => { wadah.hidden = belum.checked; tambah.hidden = belum.checked; };
  belum.addEventListener("change", atur);
  // min-w-0: fieldset bawaan peramban selebar isinya, sehingga ringkasan baris yang panjang melebarkan halaman ponsel.
  return h("fieldset", { class: "min-w-0 sm:col-span-2", data: { daftar: p.kode } },
    h("legend", { class: "label", text: p.label }),
    p.keterangan ? h("p", { class: "hint mt-0", text: p.keterangan }) : null,
    h("label", { for: belum.id, class: "mt-2 inline-flex items-center gap-2 text-sm" }, belum, "Belum ada"),
    wadah, tambah);
}

function isiDaftar(a) {
  form.querySelectorAll("[data-daftar]").forEach((fs) => {
    const p = ins.profil.find((x) => x.kode === fs.dataset.daftar);
    const d = a.daftar?.[p.kode] || {};
    const wadah = fs.querySelector("[data-baris-wadah]");
    wadah.replaceChildren(...(d.baris?.length ? d.baris.map((b) => barisDaftar(p, b)) : [barisDaftar(p)]));
    const belum = fs.querySelector("[data-belum-ada]");
    belum.checked = Boolean(d.belum_ada);
    belum.dispatchEvent(new Event("change"));
  });
}

function ambilDaftar() {
  const out = {};
  form.querySelectorAll("[data-daftar]").forEach((fs) => {
    const belum_ada = fs.querySelector("[data-belum-ada]").checked;
    const baris = belum_ada ? [] : [...fs.querySelectorAll("[data-baris]")].map((r) => {
      const b = {};
      r.querySelectorAll("[data-kolom]").forEach((el) => { const v = el.value.trim(); if (v) b[el.dataset.kolom] = v; });
      return b;
    }).filter((b) => Object.keys(b).length);
    if (belum_ada || baris.length) out[fs.dataset.daftar] = { belum_ada, baris };
  });
  return out;
}

function build() {
  const nav = h("nav", { "aria-label": "Bagian formulir", class: "flex flex-wrap gap-2" },
    [["bag-petunjuk", "Petunjuk"], ["bag-identitas", "Identitas"], ["bag-modalitas", "Modalitas"], ["bag-trl", "TRL-meter"], ["bag-irl", "IRL-meter"], ["bag-aturan", "Penetapan CRL"]]
      .map(([id, t]) => h("a", { href: "#" + id, class: "chip chip-neutral", text: t })));

  const butirProfil = (p) => p.kolom
    ? daftarProfil(p)
    : p.pilihan
      ? labeled(p.label, selectEl([["", "Belum dipilih"], ...p.pilihan.map((x) => [x.nilai, x.teks])], { data: { profil: p.kode } }), p.keterangan)
      : labeled(p.label, h("input", { type: "text", class: "input", autocomplete: "off", data: { profil: p.kode } }), p.keterangan);
  const kelompok = (k) => h("div", { class: "mt-4 grid gap-4 sm:grid-cols-2" }, ins.profil.filter((p) => p.kelompok === k).map(butirProfil));
  const identitas = kartu("bag-identitas", "Bagian A. Identitas Pusat Riset", kelompok("identitas"));
  const modalitas = kartu("bag-modalitas", "Bagian B. Modalitas Pusat Riset",
    h("p", { class: "mt-1 text-[15px] text-muted-foreground-1", text: "Tulis setiap program, produk atau layanan, mitra, fasilitas, dan potensi komersialisasi yang dimiliki. Centang Belum ada pada yang memang belum ada." }),
    kelompok("modalitas"));

  const trl = kartu("bag-trl", "Bagian C. TRL-meter",
    h("p", { class: "mt-1 text-[15px] text-muted-foreground-1", text: "Indikator kesiapan teknis. Isi daftar yang sesuai dengan kegiatan Pusat Riset." }),
    h("div", { class: "mt-4 space-y-4" }, ins.trl.map((t) => h("div", { class: "rounded-2xl border border-line-2 p-4" },
      h("h3", { class: "font-semibold", text: `TRL ${t.tingkat}. ${t.nama}` }),
      h("p", { class: "mt-1 text-sm text-muted-foreground-1", text: `Padanan layanan dan sosial humaniora: ${t.nama_padanan}. Diisi untuk ${t.lingkup === "seluruh" ? "seluruh produk atau kegiatan Pusat Riset" : "produk atau kegiatan unggulan"}.` }),
      daftarIndikator("Indikator teknologi dan produk", `${t.tingkat}.`, t.umum, "umum"),
      daftarIndikator("Padanan layanan dan sosial humaniora", `${t.tingkat}.S`, t.padanan, "padanan"),
      h("div", { class: "mt-3" }, labeled(`Tautan bukti TRL ${t.tingkat}`, urlInput("trl." + t.tingkat)))))));

  const irl = kartu("bag-irl", "Bagian D. IRL-meter",
    h("p", { class: "mt-1 text-[15px] text-muted-foreground-1", text: "Indikator kesiapan inovasi. Isi daftar yang sesuai dengan kegiatan Pusat Riset." }),
    h("div", { class: "mt-4 space-y-4" }, ins.irl.map((r) => h("div", { class: "rounded-2xl border border-line-2 p-4" },
      h("h3", { class: "font-semibold", text: `IRL ${r.tingkat}. ${r.nama} (${r.nama_en})` }),
      daftarIndikator("Indikator teknologi dan produk", `I${r.tingkat}.`, r.umum, "umum"),
      daftarIndikator("Padanan layanan dan sosial humaniora", `I${r.tingkat}.S`, r.padanan, "padanan"),
      h("div", { class: "mt-3" }, labeled(`Tautan bukti IRL ${r.tingkat}`, urlInput("irl." + r.tingkat)))))));

  mount(form, h("div", { id: "masalah", role: "alert", class: "alert alert-error hidden" }), nav, bagianPetunjuk(), identitas, modalitas,
    trl, irl, bagianAturan());
  form.addEventListener("input", tandaiBerubah);
  form.addEventListener("change", tandaiBerubah);
  form.querySelector('[data-profil="jalur"]')?.addEventListener("change", terapkanJalur);
}

// Cabang formulir menurut jalur kegiatan Pusat Riset: jalur teknologi dan produk atau layanan dan sosial humaniora
// menyembunyikan daftar indikator jalur lain; kosong atau "keduanya" menampilkan semuanya.
function terapkanJalur() {
  const v = form.querySelector('[data-profil="jalur"]')?.value;
  const satu = v === "umum" || v === "padanan";
  form.querySelectorAll("[data-jalur]").forEach((el) => { el.hidden = satu && el.dataset.jalur !== v; });
}
// Isian di daftar yang disembunyikan cabang jalur tidak ikut disimpan.
function tersembunyi(el) { return Boolean(el.closest("[data-jalur]")?.hidden); }

function tandaiBerubah() {
  dirty = true;
  simpanStatus.textContent = "Ada perubahan yang belum disimpan.";
}
window.addEventListener("beforeunload", (e) => { if (dirty) e.preventDefault(); });

function fill(a) {
  const set = (attr, map) => form.querySelectorAll(`[data-${attr}]`).forEach((el) => {
    const v = map?.[el.dataset[attr]];
    el.value = v == null ? "" : String(v);
  });
  set("profil", a.profil);
  set("capaian", a.capaian);
  set("bukti", a.bukti);
  isiDaftar(a);
  terapkanJalur();
}

function collect() {
  const ambil = (attr, num) => {
    const out = {};
    form.querySelectorAll(`[data-${attr}]`).forEach((el) => {
      if (tersembunyi(el)) return;
      const v = el.value.trim();
      if (v !== "") out[el.dataset[attr]] = num ? Number(v) : v;
    });
    return out;
  };
  return { profil: ambil("profil"), capaian: ambil("capaian", true), bukti: ambil("bukti"), daftar: ambilDaftar() };
}

function paintStatus() {
  const terkirim = asesmen.status === "terkirim";
  const waktu = asesmen.updated_at ? `Terakhir disimpan ${formatDateTime(asesmen.updated_at)}.` : "";
  mount(state, h("div", { class: "flex flex-wrap items-center gap-3" },
    terkirim ? badge("Terkirim", "ok") : badge("Draf", "pending"),
    asesmen.hasil ? h("a", { href: api.withBase("/rapor/"), class: "link text-sm",
      text: asesmen.penetapan ? `${asesmen.penetapan.kode_crl} ditetapkan ACC` : `TRL ${asesmen.hasil.trl} dan IRL ${asesmen.hasil.irl}, menunggu penetapan ACC` }) : null,
    h("span", { class: "text-sm text-muted-foreground-1", text: terkirim ? "Menyunting formulir mengembalikan status ke draf sampai dikirim ulang." : "" })));
  simpanStatus.textContent = waktu;
}

async function simpan() {
  const res = await api.request("PUT", "/asesmen/saya", collect());
  asesmen = res.asesmen;
  dirty = false;
  paintStatus();
}

btnSimpan.addEventListener("click", async () => {
  showFormError(document.getElementById("masalah"), "");
  setBusy(btnSimpan, true, "Menyimpan...");
  try {
    await simpan();
    toast("Draf tersimpan.");
  } catch (e) {
    toast(e.message, "error");
  }
  setBusy(btnSimpan, false);
});

btnKirim.addEventListener("click", async () => {
  const box = document.getElementById("masalah");
  showFormError(box, "");
  setBusy(btnKirim, true, "Mengirim...");
  try {
    await simpan();
    await api.post("/asesmen/saya/kirim");
    dirty = false;
    api.go("/rapor/");
    return;
  } catch (e) {
    const masalah = e.data && e.data.masalah;
    if (masalah && masalah.length) {
      mount(box, h("p", { class: "font-semibold", text: "Formulir belum lengkap. Lengkapi butir berikut lalu kirim lagi:" }),
        h("ul", { class: "mt-2 list-disc space-y-1 ps-5" }, masalah.map((m) => h("li", { text: m }))));
      box.classList.remove("hidden");
      box.setAttribute("tabindex", "-1");
      box.focus({ preventScroll: true });
      box.scrollIntoView({ block: "start" });
    } else {
      toast(e.message, "error");
    }
  }
  setBusy(btnKirim, false);
});
