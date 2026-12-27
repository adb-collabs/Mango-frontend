import "../common.js";
import * as api from "../api.js";
import { badge, formatDateTime, h, icon, mount, scrollRegion, setBusy, showFormError, toast } from "../ui.js";
import { lipatan, renderHasil, renderMasukan, renderPenetapan } from "../crl-view.js";
import { BTN_PRIMARY, CARD, errorState, field, loadingState, orDash, select, startAdmin } from "../admin/kit.js";

// Semua yang dipakai render dideklarasikan sebelum await tingkat modul (render dipanggil di dalamnya).
const id = new URLSearchParams(location.search).get("id") || "";
const state = document.getElementById("state");
const utama = document.getElementById("utama");
const samping = document.getElementById("samping");
const STATUS = { draf: ["Draf", "pending"], terkirim: ["Terkirim", "ok"] };
const tautan = (url, teks = "Buka bukti") => url
  ? h("a", { href: url, class: "link inline-flex items-center gap-1 text-sm", target: "_blank", rel: "noopener noreferrer", title: url }, icon("arrow-up-right", "size-3.5"), teks)
  : h("span", { class: "text-sm text-muted-foreground-1", text: "Tanpa bukti" });

if (await startAdmin("crl")) await load();

async function load() {
  mount(state, loadingState());
  try {
    const [i, d] = await Promise.all([api.get("/instrumen"), api.get(`/admin/crl/${encodeURIComponent(id)}`)]);
    mount(state);
    render(i.instrumen, d.asesmen, d.poksi_nama);
  } catch (e) {
    mount(state, errorState(e.message, load));
  }
}

function render(ins, a, nama) {
  document.getElementById("judul").textContent = `Detail CRL ${nama || "Pusat Riset"}`;
  const [label, tone] = STATUS[a.status] || [a.status, "neutral"];
  const p = a.profil || {};
  mount(document.getElementById("meta"),
    badge(label, tone),
    a.dikirim_at ? h("span", { text: `Dikirim ${formatDateTime(a.dikirim_at)}` }) : h("span", { text: "Belum pernah dikirim" }),
    h("span", { "aria-hidden": "true", text: "·" }),
    h("span", { text: `Diubah ${formatDateTime(a.updated_at)}` }),
    p.unggulan ? h("span", { "aria-hidden": "true", text: "·" }) : null,
    p.unggulan ? h("span", { text: `Unggulan: ${p.unggulan}` }) : null);

  const usang = a.penetapan && a.dikirim_at && a.penetapan.dasar_dikirim_at !== a.dikirim_at;
  mount(utama,
    a.hasil
      ? renderHasil(ins, a.hasil, a.penetapan)
      : h("p", { class: "alert alert-info", text: "Formulir belum dikirim, sehingga TRL dan IRL belum dihitung. Isian sementara dapat dilihat di bawah." }),
    a.status !== "terkirim" && a.hasil
      ? h("p", { class: "alert alert-info", text: "Pusat Riset sedang menyunting formulir; hasil di atas dari pengiriman terakhir." })
      : null,
    usang
      ? h("p", { class: "alert alert-info", text: `Pusat Riset mengirim ulang formulir setelah penetapan. Penetapan di atas berdasarkan pengiriman ${formatDateTime(a.penetapan.dasar_dikirim_at)}; tinjau dan simpan ulang penetapan.` })
      : null,
    profilPoksi(ins, a),
    isianIndikator(ins, a));

  const tertutup = (teks, isi) => h("div", { class: `${CARD} p-5` }, isi, h("p", { class: "mt-3 text-sm text-muted-foreground-1", text: teks }));
  mount(samping, h("div", { class: "space-y-4 xl:sticky xl:top-20" },
    h("h2", { class: "font-display text-2xl font-semibold tracking-tight", text: "Penetapan CRL" }),
    a.status === "terkirim"
      ? formPenetapan(ins, a)
      : tertutup("Penetapan dapat disimpan setelah formulir dikirim.", a.penetapan ? renderPenetapan(ins, a.penetapan) : null),
    h("h2", { class: "pt-4 font-display text-2xl font-semibold tracking-tight", text: "Masukan ACC" }),
    a.status === "terkirim"
      ? formMasukan(a)
      : tertutup("Masukan dapat ditulis setelah formulir dikirim.", renderMasukan(a.masukan))));
}

function profilPoksi(ins, a) {
  const p = a.profil || {};
  return lipatan("h-profil", "Identitas dan modalitas Pusat Riset", [p.ketua && `Ketua ${p.ketua}`, (p.s2 || p.s3) && `${p.s2 || 0} anggota S2, ${p.s3 || 0} anggota S3`, p.kepakaran].filter(Boolean).join("; ") || "Belum diisi",
    h("div", { class: `${CARD} p-5` },
      h("dl", { class: "grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3" }, ins.profil.filter((x) => !x.kolom).map((x) => h("div", { class: "min-w-0" },
        h("dt", { class: "text-xs font-semibold text-muted-foreground-1", text: x.label }),
        h("dd", { class: "mt-0.5 whitespace-pre-line break-words text-[15px]", text: orDash(x.pilihan?.find((o) => o.nilai === p[x.kode])?.teks || p[x.kode]) })))),
      ins.profil.filter((x) => x.kolom).map((x) => daftarProfil(x, (a.daftar || {})[x.kode]))));
}

// Butir profil berbentuk baris berulang: tabel per butir, atau keterangan Belum ada / belum diisi.
function daftarProfil(x, d) {
  const judul = h("h3", { class: "text-xs font-semibold text-muted-foreground-1", text: x.label });
  if (!d || (!d.belum_ada && !(d.baris || []).length)) return h("div", { class: "mt-5" }, judul, h("p", { class: "mt-0.5 text-[15px]", text: orDash("") }));
  if (d.belum_ada) return h("div", { class: "mt-5" }, judul, h("p", { class: "mt-0.5 text-[15px]", text: "Belum ada" }));
  return h("div", { class: "mt-5" }, judul, scrollRegion(h("div", { class: "mt-1.5 overflow-x-auto" }, h("table", { class: "tbl w-full" },
    h("caption", { class: "sr-only", text: x.label }),
    h("thead", {}, h("tr", {}, x.kolom.map((c) => h("th", { scope: "col", text: c.label })))),
    h("tbody", {}, d.baris.map((b) => h("tr", {}, x.kolom.map((c) => h("td", { class: "align-top", text: orDash(b[c.kode]) }))))))), x.label));
}

// Teks pilihan yang dipilih Pusat Riset untuk satu indikator.
function pilihanTerpilih(b, capaian) {
  const p = (b.pilihan || []).find((x) => x.capaian === capaian);
  return p ? `Pilihan ${p.huruf}: ${p.teks}` : "";
}

function tabelIndikator(judul, butir, cap) {
  const terisi = butir.filter((b) => cap[b.kode] != null);
  if (!terisi.length) return null;
  return scrollRegion(h("div", { class: "mt-3 overflow-x-auto" }, h("table", { class: "tbl w-full" },
    h("caption", { class: "sr-only", text: judul }),
    h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "No" }), h("th", { scope: "col", text: judul }), h("th", { scope: "col", text: "Capaian" }))),
    h("tbody", {}, butir.map((b, i) => h("tr", {},
      h("td", { class: "align-top", text: String(i + 1) }),
      h("td", { class: "align-top text-sm leading-6" }, b.teks,
        cap[b.kode] != null ? h("span", { class: "mt-1 block text-xs text-muted-foreground-1", text: pilihanTerpilih(b, cap[b.kode]) }) : null),
      h("td", { class: "w-44 align-top" }, cap[b.kode] == null
        ? h("span", { class: "text-sm text-muted-foreground-1", text: "Belum diisi" })
        : h("div", { class: "flex items-center gap-2" },
          h("progress", { class: "meter", value: String(cap[b.kode]), max: "100", "aria-label": `Capaian ${b.teks}: ${cap[b.kode]} persen` }),
          h("span", { class: "w-12 shrink-0 text-xs", text: `${cap[b.kode]}%` })))))))), judul);
}

// Isian TRL-meter dan IRL-meter per tingkat, beserta rata-rata dan tautan bukti tingkat itu.
function isianIndikator(ins, a) {
  const bukti = a.bukti || {}, cap = a.capaian || {};
  const tingkat = (jenis, x) => {
    const umum = tabelIndikator("Indikator teknologi dan produk", x.umum, cap);
    const padanan = tabelIndikator("Padanan layanan dan sosial humaniora", x.padanan, cap);
    const rata = a.hasil ? a.hasil[`rata_${jenis}`][x.tingkat] : null;
    const label = jenis.toUpperCase();
    return h("div", { class: "rounded-2xl border border-line-2 p-4" },
      h("div", { class: "flex flex-wrap items-center justify-between gap-2" },
        h("h4", { class: "font-semibold", text: `${label} ${x.tingkat}. ${x.nama}${x.nama_en ? ` (${x.nama_en})` : ""}` }),
        h("div", { class: "flex items-center gap-3" },
          rata != null ? h("span", { class: "text-sm text-muted-foreground-1", text: `rata-rata ${Math.round(rata)} persen` }) : null,
          tautan(bukti[`${jenis}.${x.tingkat}`]))),
      umum || padanan ? [umum, padanan] : h("p", { class: "mt-2 text-sm text-muted-foreground-1", text: "Indikator belum diisi." }));
  };
  const terisi = (xs) => xs.filter((x) => [...x.umum, ...x.padanan].some((b) => cap[b.kode] != null)).length;
  const bagian = (judul, jenis, xs) => h("details", {},
    h("summary", {}, h("span", {}, h("span", { class: "block", text: judul }),
      h("span", { class: "block text-sm font-normal text-muted-foreground-1", text: `${terisi(xs)} dari ${xs.length} tingkat berisi` })), icon("chevron-down", "fold-chevron")),
    h("div", { class: "fold-body space-y-3" }, xs.map((x) => tingkat(jenis, x))));
  return h("section", { "aria-labelledby": "h-isian", class: "pt-4" },
    h("h2", { id: "h-isian", class: "mb-3 font-display text-xl font-semibold tracking-tight", text: "Isian TRL-meter dan IRL-meter" }),
    h("div", { class: "fold" }, bagian("TRL-meter", "trl", ins.trl), bagian("IRL-meter", "irl", ins.irl)));
}

// Penetapan ACC: TRL dan IRL terverifikasi (bawaan: isian Pusat Riset), catatan pemeriksaan, pertimbangan empat
// dimensi, dan satu tingkat CRL. Menyimpan ulang menimpa penetapan sebelumnya.
function formPenetapan(ins, a) {
  const p = a.penetapan || {}, hs = a.hasil || {};
  const area = (v) => { const t = h("textarea", { class: "input min-h-20", rows: "3" }); t.value = v || ""; return t; };
  const tingkat = (v) => select([...Array(10).keys()].map((n) => [String(n), String(n)]), String(v ?? 0));
  const trl = tingkat(p.trl ?? hs.trl), irl = tingkat(p.irl ?? hs.irl);
  const catatan = area(p.catatan);
  const dimensi = Object.fromEntries(ins.dimensi.map((d) => [d.kode, area((p.dimensi || {})[d.kode])]));
  const crl = select([["", "Belum ditetapkan"], ...ins.crl.map((c) => [String(c.tingkat), `${c.kode}. ${c.arti} (${c.acuan})`])], p.kode_crl ? String(p.crl) : "");
  const err = h("div", { role: "alert", class: "alert alert-error hidden" });
  const btn = h("button", { type: "submit", class: `${BTN_PRIMARY} w-full`, text: "Simpan penetapan" });
  const form = h("form", { class: `${CARD} space-y-4 p-5`, novalidate: true },
    err,
    h("div", { class: "grid grid-cols-2 gap-3" },
      field("p-trl", "TRL terverifikasi", trl, `Diisi Pusat Riset: ${hs.trl ?? 0}`),
      field("p-irl", "IRL terverifikasi", irl, `Diisi Pusat Riset: ${hs.irl ?? 0}`)),
    field("p-catatan", "Catatan pemeriksaan TRL dan IRL", catatan),
    h("fieldset", { class: "space-y-4" },
      h("legend", { class: "text-sm font-semibold", text: "Pertimbangan empat dimensi" }),
      ins.dimensi.map((d) => field(`p-dim-${d.kode}`, d.nama, dimensi[d.kode], `${d.arti} Sumber: ${/^[A-Z][a-z]/.test(d.sumber) ? d.sumber[0].toLowerCase() + d.sumber.slice(1) : d.sumber}.`))),
    field("p-crl", "Tingkat CRL", crl, "Ditetapkan secara menyeluruh dengan empat dimensi sebagai pertimbangan."),
    p.ditetapkan_at ? h("p", { class: "text-xs text-muted-foreground-1", text: `Terakhir ditetapkan oleh ${p.nama_penetap}, ${formatDateTime(p.ditetapkan_at)}.` }) : null,
    btn);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showFormError(err, "");
    if (crl.value === "") {
      showFormError(err, "Pilih tingkat CRL yang ditetapkan.");
      crl.focus();
      return;
    }
    setBusy(btn, true, "Menyimpan...");
    try {
      await api.request("PUT", `/admin/crl/${encodeURIComponent(a.id)}/penetapan`, {
        trl: Number(trl.value), irl: Number(irl.value), crl: Number(crl.value), catatan: catatan.value.trim(),
        dimensi: Object.fromEntries(Object.entries(dimensi).map(([k, el]) => [k, el.value.trim()])),
      });
      toast("Penetapan tersimpan.");
      await load();
    } catch (ex) {
      showFormError(err, ex.message);
      setBusy(btn, false);
    }
  });
  return form;
}

function formMasukan(a) {
  const m = a.masukan || {};
  const area = (v) => { const t = h("textarea", { class: "input min-h-20", rows: "3" }); t.value = v || ""; return t; };
  const f = { kekuatan: area(m.kekuatan), langkah: area(m.langkah), skema: area(m.skema), mitra: area(m.mitra), direktorat: area(m.direktorat), catatan: area(m.catatan) };
  const kematangan = select([["", "Belum ditetapkan"], ["Mapan", "Mapan"], ["Berkembang", "Berkembang"], ["Rintisan", "Rintisan"]], m.kematangan || "");
  const err = h("div", { role: "alert", class: "alert alert-error hidden" });
  const btn = h("button", { type: "submit", class: `${BTN_PRIMARY} w-full`, text: "Simpan masukan" });
  const form = h("form", { class: `${CARD} space-y-4 p-5`, novalidate: true },
    err,
    field("m-kekuatan", "Kekuatan utama Pusat Riset", f.kekuatan),
    field("m-langkah", "Langkah untuk menutup kekurangan menuju gate berikutnya", f.langkah),
    field("m-skema", "Skema kolaborasi yang direkomendasikan", f.skema),
    field("m-mitra", "Mitra yang disarankan", f.mitra),
    field("m-direktorat", "Direktorat pendamping", f.direktorat),
    field("m-kematangan", "Kematangan Pusat Riset", kematangan),
    field("m-catatan", "Catatan lain", f.catatan),
    m.diberikan_at ? h("p", { class: "text-xs text-muted-foreground-1", text: `Terakhir disimpan oleh ${m.nama_pemberi}, ${formatDateTime(m.diberikan_at)}.` }) : null,
    btn);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showFormError(err, "");
    setBusy(btn, true, "Menyimpan...");
    try {
      const body = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value.trim()]));
      body.kematangan = kematangan.value;
      await api.request("PUT", `/admin/crl/${encodeURIComponent(a.id)}/masukan`, body);
      toast("Masukan tersimpan.");
      await load();
    } catch (ex) {
      showFormError(err, ex.message);
      setBusy(btn, false);
    }
  });
  return form;
}
