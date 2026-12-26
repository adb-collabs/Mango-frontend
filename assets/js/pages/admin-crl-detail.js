import "../common.js";
import * as api from "../api.js";
import { badge, formatDateTime, h, icon, mount, scrollRegion, setBusy, showFormError, toast } from "../ui.js";
import { lipatan, renderHasil, renderMasukan } from "../crl-view.js";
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

  mount(utama,
    a.hasil
      ? renderHasil(ins, a.hasil, a.dokumen || {})
      : h("p", { class: "alert alert-info", text: "Formulir belum dikirim, sehingga CRL belum dihitung. Isian sementara dapat dilihat di bawah." }),
    a.status !== "terkirim" && a.hasil
      ? h("p", { class: "alert alert-info", text: "Pusat Riset sedang menyunting formulir; hasil di atas dari pengiriman terakhir." })
      : null,
    profilPoksi(ins, a),
    isianZona(ins, a));

  mount(samping, h("div", { class: "space-y-4 xl:sticky xl:top-20" },
    h("h2", { class: "font-display text-2xl font-semibold tracking-tight", text: "Masukan ACC" }),
    a.status === "terkirim"
      ? formMasukan(a)
      : h("div", { class: `${CARD} p-5` }, renderMasukan(a.masukan),
        h("p", { class: "mt-3 text-sm text-muted-foreground-1", text: "Masukan dapat ditulis setelah formulir dikirim." }))));
}

function profilPoksi(ins, a) {
  const p = a.profil || {};
  return lipatan("h-profil", "Profil Pusat Riset", [p.ketua && `Ketua ${p.ketua}`, (p.s2 || p.s3) && `${p.s2 || 0} anggota S2, ${p.s3 || 0} anggota S3`, p.kepakaran].filter(Boolean).join("; ") || "Belum diisi",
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

function isianZona(ins, a) {
  const bukti = a.bukti || {}, cap = a.capaian || {}, jaw = a.jawaban || {}, dok = a.dokumen || {};
  const zona = ins.zona.map((z, zi) => {
    const tanya = [...z.tanya, z.butuh].map((q) => h("div", { class: "border-b border-line-2 py-3 last:border-0" },
      h("p", { class: "text-sm font-semibold", text: `${q.kode}. ${q.teks}` }),
      h("p", { class: "mt-1 whitespace-pre-line text-[15px] leading-7", text: orDash(jaw[q.kode]) }),
      bukti[q.kode] ? h("p", { class: "mt-1" }, tautan(bukti[q.kode])) : null));
    const trl = z.trl.map((n) => {
      const t = ins.trl.find((x) => x.tingkat === n);
      const umum = tabelIndikator("Indikator teknologi dan produk", t.umum, cap);
      const padanan = tabelIndikator("Padanan layanan dan sosial humaniora", t.padanan, cap);
      const rata = a.hasil ? a.hasil.rata_trl[n] : null;
      return h("div", { class: "rounded-2xl border border-line-2 p-4" },
        h("div", { class: "flex flex-wrap items-center justify-between gap-2" },
          h("h4", { class: "font-semibold", text: `TRL ${n}. ${t.nama}` }),
          h("div", { class: "flex items-center gap-3" },
            rata != null ? h("span", { class: "text-sm text-muted-foreground-1", text: `rata-rata ${Math.round(rata)} persen` }) : null,
            tautan(bukti["trl." + n]))),
        umum || padanan ? [umum, padanan] : h("p", { class: "mt-2 text-sm text-muted-foreground-1", text: "Indikator belum diisi." }));
    });
    const irl = z.irl.map((n) => {
      const r = ins.irl.find((x) => x.tingkat === n);
      const umum = tabelIndikator("Indikator teknologi dan produk", r.umum, cap);
      const padanan = tabelIndikator("Padanan layanan dan sosial humaniora", r.padanan, cap);
      const rata = a.hasil && a.hasil.rata_irl ? a.hasil.rata_irl[n] : null;
      return h("div", { class: "rounded-2xl border border-line-2 p-4" },
        h("div", { class: "flex flex-wrap items-center justify-between gap-2" },
          h("h4", { class: "font-semibold", text: `IRL ${n}. ${r.nama} (${r.nama_en})` }),
          h("div", { class: "flex items-center gap-3" },
            rata != null ? h("span", { class: "text-sm text-muted-foreground-1", text: `rata-rata ${Math.round(rata)} persen` }) : null,
            tautan(bukti["irl." + n]))),
        umum || padanan ? [umum, padanan] : h("p", { class: "mt-2 text-sm text-muted-foreground-1", text: "Indikator belum diisi." }));
    });
    const dokumen = h("ul", { class: "divide-y divide-line-2" }, z.dokumen.map((d) => h("li", { class: "flex flex-wrap items-center justify-between gap-3 py-2.5" },
      h("span", { class: "text-sm" }, h("span", { class: "font-semibold", text: `Gate ${d.gate}. ` }), d.nama,
        h("span", { class: "ms-2 text-xs text-muted-foreground-1", text: d.jalur === "padanan" ? "layanan dan sosial humaniora" : "teknologi dan produk" })),
      h("span", { class: "flex items-center gap-3" }, dok[d.kode] === "Ada" ? badge("Ada", "ok") : badge(dok[d.kode] || "Belum diisi", "neutral"), tautan(bukti[d.kode], "Buka dokumen")))));
    const terisi = [...z.tanya, z.butuh].filter((q) => jaw[q.kode]).length;
    return h("details", {},
      h("summary", {}, h("span", {}, h("span", { class: "block", text: z.nama }), h("span", { class: "block text-sm font-normal text-muted-foreground-1", text: `${z.direktorat}, fokus ${z.fokus}; ${terisi} dari ${z.tanya.length + 1} pertanyaan terjawab` })), icon("chevron-down", "fold-chevron")),
      h("div", { class: "fold-body space-y-6" },
        h("div", {}, h("h3", { class: "text-sm font-semibold text-muted-foreground-1", text: "Kegiatan, talenta, dasar, dan kebutuhan" }), tanya),
        h("div", { class: "space-y-3" }, h("h3", { class: "text-sm font-semibold text-muted-foreground-1", text: "Indikator kesiapan teknis (TRL)" }), trl),
        h("div", { class: "space-y-3" }, h("h3", { class: "text-sm font-semibold text-muted-foreground-1", text: "Indikator kesiapan inovasi (IRL)" }), irl),
        h("div", {}, h("h3", { class: "text-sm font-semibold text-muted-foreground-1", text: "Dokumen gate" }), dokumen)));
  });
  const p = ins.profil_inovasi;
  const profil = p ? h("details", {},
    h("summary", {}, h("span", {}, h("span", { class: "block", text: "Profil kesiapan inovasi" }),
      h("span", { class: "block text-sm font-normal text-muted-foreground-1", text: `${p.dimensi.filter((d) => cap[d.kode]).length} dari ${p.dimensi.length} dimensi terisi` })), icon("chevron-down", "fold-chevron")),
    h("div", { class: "fold-body" }, h("ul", { class: "divide-y divide-line-2" }, p.dimensi.map((d) => {
      const x = d.pilihan.find((o) => o.capaian === cap[d.kode]);
      return h("li", { class: "flex flex-wrap items-start justify-between gap-3 py-2.5" },
        h("span", { class: "min-w-0 text-sm" }, h("span", { class: "block font-semibold", text: d.nama }),
          h("span", { class: "block text-xs text-muted-foreground-1", text: x ? `Tingkat ${x.capaian}: ${x.teks}` : "Belum dipilih" })),
        tautan(bukti[d.kode]));
    })))) : null;
  return h("section", { "aria-labelledby": "h-isian", class: "pt-4" },
    h("h2", { id: "h-isian", class: "mb-3 font-display text-xl font-semibold tracking-tight", text: "Isian per zona" }),
    h("div", { class: "fold" }, zona, profil));
}

function formMasukan(a) {
  const m = a.masukan || {};
  const area = (v) => { const t = h("textarea", { class: "input min-h-20", rows: "3" }); t.value = v || ""; return t; };
  const f = { kekuatan: area(m.kekuatan), langkah: area(m.langkah), skema: area(m.skema), mitra: area(m.mitra), direktorat: area(m.direktorat), catatan: area(m.catatan) };
  if (!m.skema && a.hasil && a.hasil.kekurangan) f.skema.placeholder = `Mis. ${a.hasil.kekurangan.skema.join(", ")}`;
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
