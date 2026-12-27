// Tampilan hasil CRL bersama: rapor Pusat Riset dan detail di panel ACC.
// Semua DOM dibangun dengan h() (createElement/textContent); batang capaian memakai <progress>, tanpa gaya inline.
import { badge, formatDateTime, h, icon } from "./ui.js";

// Warna kematangan mangga per tingkat CRL (hanya penanda dekoratif; teks tidak pernah ditaruh di atasnya).
const MATANG = ["bg-line-3", "bg-[#8CC63F]", "bg-[#C7CF2F]", "bg-[#F6BE1E]", "bg-[#F5912A]", "bg-[#E35B21]"];

// Lipatan bagian: judul dan ringkasan satu baris di bilah lipatan, isi di dalamnya.
export function lipatan(id, judulnya, ringkas, isi, buka = false) {
  return h("div", { class: "fold" },
    h("details", { open: buka ? true : null },
      h("summary", {},
        h("span", { class: "min-w-0" },
          h("h2", { id, class: "font-display text-xl font-semibold tracking-tight", text: judulnya }),
          ringkas ? h("span", { class: "mt-0.5 block text-sm font-normal text-muted-foreground-1", text: ringkas }) : null),
        icon("chevron-down", "fold-chevron")),
      h("div", { class: "fold-body" }, isi)));
}

const persen = (v) => `${Math.round(v || 0)} persen`;
function batang(nilai, label) {
  return h("progress", { class: "meter", value: String(Math.round(nilai || 0)), max: "100", "aria-label": label });
}

// ── Ringkasan: CRL yang ditetapkan ACC, TRL dan IRL ──
// Sebelum penetapan, TRL dan IRL adalah isian Pusat Riset (self-declare) dan CRL menunggu ACC.
export function renderRingkasan(ins, hasil, penetapan) {
  const p = penetapan;
  const tingkat = p ? ins.crl.find((c) => c.tingkat === p.crl) || {} : {};
  const angka = (label, nilai, ket) => h("div", { class: "card p-5" },
    h("p", { class: "text-sm font-medium text-muted-foreground-1", text: label }),
    h("p", { class: "mt-2 font-display text-5xl font-semibold leading-none tracking-tight", text: String(nilai) }),
    ket ? h("p", { class: "mt-2 text-sm text-muted-foreground-1", text: ket }) : null);
  const crl = h("div", { class: "card overflow-hidden" },
    h("div", { class: `h-2 ${p ? MATANG[p.crl] : "bg-line-2"}`, "aria-hidden": "true" }),
    h("div", { class: "p-5" },
      h("p", { class: "text-sm font-medium text-muted-foreground-1", text: "Collaboration Readiness Level" }),
      p
        ? [h("p", { class: "mt-2 font-display text-5xl font-semibold leading-none tracking-tight", text: p.kode_crl }),
          h("p", { class: "mt-2 text-sm font-semibold", text: tingkat.arti || "" }),
          tingkat.keterangan ? h("p", { class: "mt-1 text-sm text-muted-foreground-1", text: tingkat.keterangan }) : null,
          h("p", { class: "mt-1 text-xs text-muted-foreground-1", text: `Ditetapkan ACC, ${formatDateTime(p.ditetapkan_at)}.` })]
        : [h("p", { class: "mt-2 font-display text-3xl font-semibold leading-tight tracking-tight", text: "Menunggu penetapan" }),
          h("p", { class: "mt-2 text-sm text-muted-foreground-1", text: "ACC memeriksa ulang TRL dan IRL, lalu menetapkan CRL dengan mempertimbangkan empat dimensi kesiapan kolaborasi." })],
      h("div", { class: "mt-4 grid grid-cols-5 gap-1", "aria-hidden": "true" },
        [1, 2, 3, 4, 5].map((n) => h("span", { class: `h-1.5 rounded-full ${p && n <= p.crl ? MATANG[n] : "bg-line-2"}` })))));
  const diisi = (nilai) => `diisi Pusat Riset: ${nilai}`;
  return h("div", { class: "grid gap-4 md:grid-cols-[1.4fr_1fr_1fr]" },
    crl,
    p ? angka("TRL terverifikasi", p.trl, diisi(hasil.trl)) : angka("TRL", hasil.trl, "diisi Pusat Riset, menunggu pemeriksaan ACC"),
    p ? angka("IRL terverifikasi", p.irl, diisi(hasil.irl)) : angka("IRL", hasil.irl, "diisi Pusat Riset, menunggu pemeriksaan ACC"));
}

// Catatan pemeriksaan ACC; pertimbangan empat dimensi hanya dikirim backend ke panel ACC.
export function renderPenetapan(ins, p) {
  if (!p) return null;
  const dimensi = p.dimensi ? ins.dimensi.filter((d) => p.dimensi[d.kode]) : [];
  return h("section", { class: "card p-5", "aria-labelledby": "h-penetapan" },
    h("h2", { id: "h-penetapan", class: "font-display text-xl font-semibold tracking-tight", text: "Pemeriksaan ACC" }),
    h("dl", { class: "mt-3 space-y-3" },
      h("div", {}, h("dt", { class: "text-sm font-semibold", text: "Catatan pemeriksaan TRL dan IRL" }),
        h("dd", { class: "mt-0.5 whitespace-pre-line text-[15px] leading-7", text: p.catatan || "Tanpa catatan." })),
      dimensi.map((d) => h("div", {}, h("dt", { class: "text-sm font-semibold", text: `Dimensi ${d.nama.charAt(0).toLowerCase()}${d.nama.slice(1)}` }),
        h("dd", { class: "mt-0.5 whitespace-pre-line text-[15px] leading-7", text: p.dimensi[d.kode] })))),
    h("p", { class: "mt-3 flex items-center gap-2 text-xs text-muted-foreground-1" }, icon("user", "size-3.5"),
      `${p.nama_penetap || "ACC"}, ${formatDateTime(p.ditetapkan_at)}`));
}

// ── Tangga TRL dan IRL ──
export function renderTangga(ins, hasil) {
  const kosong = tanpaBukti(hasil);
  const baris = (label, nama, rata, tercapai, catatan, kunci) => h("li", { class: "grid items-center gap-x-4 gap-y-1 border-b border-line-2 py-3 last:border-0 sm:grid-cols-[4rem_minmax(0,1fr)_10rem_auto]" },
    h("span", { class: "text-sm font-semibold", text: label }),
    h("div", { class: "min-w-0" },
      h("p", { class: "text-sm leading-6", text: nama }),
      catatan ? h("p", { class: "text-xs text-muted-foreground-1", text: catatan }) : null),
    h("div", { class: "flex items-center gap-2" }, batang(rata, `${label}: rata-rata capaian ${persen(rata)}`),
      h("span", { class: "w-20 shrink-0 text-xs text-muted-foreground-1", text: persen(rata) })),
    h("span", { class: "flex flex-wrap gap-1.5 sm:justify-self-end" }, tercapai ? badge("Tercapai", "ok") : badge("Belum", "neutral"),
      kosong.has(kunci) ? badge("Bukti belum ada", "pending") : null));
  const trl = [...ins.trl].reverse().map((t) => baris(`TRL ${t.tingkat}`, t.nama, hasil.rata_trl[t.tingkat], hasil.trl_tercapai[t.tingkat],
    hasil.rata_trl[t.tingkat] > 0 ? `daftar ${hasil.daftar_trl[t.tingkat] === "padanan" ? "padanan layanan dan sosial humaniora" : "teknologi dan produk"}` : "", `trl.${t.tingkat}`));
  const irl = [...ins.irl].reverse().map((r) => baris(`IRL ${r.tingkat}`, `${r.nama} (${r.nama_en})`, hasil.rata_irl[r.tingkat], hasil.irl_tercapai[r.tingkat],
    hasil.rata_irl[r.tingkat] > 0 ? `daftar ${(hasil.daftar_irl || [])[r.tingkat] === "padanan" ? "padanan layanan dan sosial humaniora" : "teknologi dan produk"}` : "", `irl.${r.tingkat}`));
  return lipatan("h-tangga", "Tangga TRL dan IRL yang diisi Pusat Riset", `TRL ${hasil.trl} dan IRL ${hasil.irl}; tingkat tercapai bila rata-rata capaiannya minimal ${ins.ambang} persen (aturan TKT-Meter).`,
    h("div", { class: "space-y-4" },
      h("div", { class: "card p-5" }, h("h3", { class: "font-semibold", text: `Kesiapan teknis (TRL ${hasil.trl})` }), h("ol", { class: "mt-2" }, trl)),
      h("div", { class: "card p-5" }, h("h3", { class: "font-semibold", text: `Kesiapan inovasi (IRL ${hasil.irl})` }), h("ol", { class: "mt-2" }, irl))));
}

// Bukti bersifat opsional; kunci bukti yang kosong saat formulir dikirim ditandai di rapor dan panel ACC.
function tanpaBukti(hasil) { return new Set(hasil.bukti_belum_ada || []); }

export function renderBuktiBelumAda(ins, hasil) {
  const daftar = hasil.bukti_belum_ada || [];
  if (!daftar.length) return null;
  const label = (x) => x.replace(/^(trl|irl)\./, (_, j) => `${j.toUpperCase()} `);
  return h("section", { class: "alert alert-info", "aria-label": "Bukti belum ada" },
    h("p", { class: "font-semibold", text: `Bukti belum ada untuk ${daftar.length} isian` }),
    h("p", { class: "mt-1 text-sm leading-6", text: daftar.map(label).join("; ") + "." }));
}

// Rapor lengkap: CRL dan TRL/IRL, catatan pemeriksaan ACC, penanda bukti, dan tangga TRL dan IRL yang diisi.
export function renderHasil(ins, hasil, penetapan) {
  return h("div", { class: "space-y-4" },
    h("div", { class: "pb-4" }, renderRingkasan(ins, hasil, penetapan)),
    renderPenetapan(ins, penetapan),
    renderBuktiBelumAda(ins, hasil),
    renderTangga(ins, hasil),
    h("p", { class: "text-xs text-muted-foreground-1", text: `TRL dan IRL dihitung dengan aturan versi ${hasil.versi_aturan}.` }));
}

// Masukan ACC (baca saja).
export function renderMasukan(m) {
  if (!m) return h("p", { class: "text-[15px] text-muted-foreground-1", text: "ACC belum memberikan masukan." });
  const baris = [["Kekuatan utama", m.kekuatan], ["Langkah menutup kekurangan menuju gate berikutnya", m.langkah],
    ["Skema kolaborasi yang direkomendasikan", m.skema], ["Mitra yang disarankan", m.mitra], ["Direktorat pendamping", m.direktorat],
    ["Kematangan Pusat Riset", m.kematangan], ["Catatan lain", m.catatan]].filter(([, v]) => v);
  return h("div", { class: "space-y-3" },
    h("dl", { class: "space-y-3" }, baris.map(([k, v]) => h("div", {},
      h("dt", { class: "text-sm font-semibold", text: k }),
      h("dd", { class: "mt-0.5 whitespace-pre-line text-[15px] leading-7", text: v })))),
    h("p", { class: "flex items-center gap-2 text-xs text-muted-foreground-1" }, icon("user", "size-3.5"),
      `${m.nama_pemberi || "ACC"}, ${formatDateTime(m.diberikan_at)}`));
}
