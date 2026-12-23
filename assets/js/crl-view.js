// Tampilan hasil CRL bersama: rapor Pusat Riset dan detail di panel ACC.
// Semua DOM dibangun dengan h() (createElement/textContent); batang capaian memakai <progress>, tanpa gaya inline.
import { badge, formatDateTime, h, icon, scrollRegion } from "./ui.js";

// Warna kematangan mangga per tingkat CRL (hanya penanda dekoratif; teks tidak pernah ditaruh di atasnya).
const MATANG = ["bg-line-3", "bg-[#8CC63F]", "bg-[#C7CF2F]", "bg-[#F6BE1E]", "bg-[#F5912A]", "bg-[#E35B21]"];
const ZONA_GATE = [["Hulu", [1, 2]], ["Tengah", [3, 4]], ["Hilir", [5]]];

// Peta kode -> teks untuk indikator, dokumen, dan skema dari instrumen.
export function kamus(ins) {
  const teks = {}, dokumen = {}, skema = {};
  for (const t of ins.trl) {
    for (const b of t.umum) teks[b.kode] = `TRL ${t.tingkat}: ${b.teks}`;
    for (const b of t.padanan) teks[b.kode] = `TRL ${t.tingkat} (padanan): ${b.teks}`;
  }
  for (const r of ins.irl) {
    for (const b of r.umum) teks[b.kode] = `IRL ${r.tingkat}: ${b.teks}`;
    for (const b of r.padanan) teks[b.kode] = `IRL ${r.tingkat} (padanan): ${b.teks}`;
  }
  for (const a of (ins.katsinov ? ins.katsinov.aspek : [])) for (const b of a.butir) teks[b.kode] = `Katsinov ${a.nama.toLowerCase()} ${b.kode_sumber}: ${b.teks}`;
  for (const z of ins.zona) for (const d of z.dokumen) dokumen[d.kode] = `Gate ${d.gate}: ${d.nama}`;
  for (const s of ins.skema) skema[s.kode] = s;
  return { teks, dokumen, skema };
}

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

// ── Ringkasan: CRL, TRL, IRL ──
export function renderRingkasan(ins, hasil) {
  const tingkat = ins.crl.find((c) => c.kode === hasil.kode_crl) || {};
  const angka = (label, nilai, ket) => h("div", { class: "card p-5" },
    h("p", { class: "text-sm font-medium text-muted-foreground-1", text: label }),
    h("p", { class: "mt-2 font-display text-5xl font-semibold leading-none tracking-tight", text: String(nilai) }),
    ket ? h("p", { class: "mt-2 text-sm text-muted-foreground-1", text: ket }) : null);
  const crl = h("div", { class: "card overflow-hidden" },
    h("div", { class: `h-2 ${MATANG[hasil.crl]}`, "aria-hidden": "true" }),
    h("div", { class: "p-5" },
      h("p", { class: "text-sm font-medium text-muted-foreground-1", text: "Collaboration Readiness Level" }),
      h("p", { class: "mt-2 font-display text-5xl font-semibold leading-none tracking-tight", text: hasil.kode_crl }),
      h("p", { class: "mt-2 text-sm font-semibold", text: tingkat.arti || "" }),
      tingkat.keterangan ? h("p", { class: "mt-1 text-sm text-muted-foreground-1", text: tingkat.keterangan }) : null,
      h("div", { class: "mt-4 grid grid-cols-5 gap-1", "aria-hidden": "true" },
        [1, 2, 3, 4, 5].map((n) => h("span", { class: `h-1.5 rounded-full ${n <= hasil.crl ? MATANG[n] : "bg-line-2"}` })))));
  return h("div", { class: "grid gap-4 md:grid-cols-[1.4fr_1fr_1fr]" },
    crl,
    angka("TRL", hasil.trl, "tingkat kesiapan teknis tertinggi yang tercapai"),
    angka("IRL", hasil.irl, "tingkat kesiapan inovasi tertinggi yang tercapai"));
}

// ── Jalur lima gate di tiga zona ──
export function renderJalurGate(ins, hasil, dokumen) {
  const k = kamus(ins);
  const berikut = hasil.crl < 5 ? hasil.crl + 1 : null;
  const lolos = ins.gate.filter((g) => hasil.gate_lolos[g.no]).length;
  const baris = [];
  for (const [nama, nos] of ZONA_GATE) {
    const z = ins.zona.find((x) => x.nama.toLowerCase().endsWith(nama.toLowerCase()));
    baris.push(h("tr", { class: "bg-muted/50" },
      h("th", { scope: "colgroup", colspan: "4", class: "text-start text-sm font-semibold" },
        `Zona ${nama.toLowerCase()}`, h("span", { class: "ms-2 font-normal text-muted-foreground-1", text: z ? `${z.direktorat}, fokus ${z.fokus}` : "" }))));
    for (const n of nos) {
      const g = ins.gate.find((x) => x.no === n);
      const ok = hasil.gate_lolos[g.no];
      const butirDok = (d) => {
        const ada = dokumen ? dokumen[d] === "Ada" : false;
        return h("li", { class: "flex items-start gap-1.5" },
          icon(ada ? "check-circle" : "x", `mt-1 size-3.5 shrink-0 ${ada ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground-1"}`),
          h("span", { text: (k.dokumen[d] || d).replace(/^Gate \d+: /, "") }));
      };
      const jalur = (judul, daftar) => h("li", {},
        h("span", { class: "block text-xs font-semibold text-muted-foreground-1", text: judul }),
        h("ul", { class: "mt-0.5 space-y-1" }, daftar.map(butirDok)));
      const dok = [jalur("Teknologi dan produk", g.dokumen), jalur("Layanan dan sosial humaniora", g.dokumen_padanan || [])];
      const cara = g.dokumen_cara === "salah satu" ? "Cukup salah satu dokumen." : "Semua dokumen pada salah satu jalur.";
      baris.push(h("tr", { class: g.no === berikut ? "outline-2 -outline-offset-2 outline-marker-line" : null },
        h("th", { scope: "row", class: "align-top text-start" },
          h("span", { class: "block text-xs font-semibold text-muted-foreground-1", text: `Gate ${g.no}` }),
          h("span", { class: "block font-semibold", text: g.nama }),
          h("span", { class: "block text-xs font-normal text-muted-foreground-1", text: g.pengelola })),
        h("td", { class: "align-top text-sm" },
          h("span", { class: "block whitespace-nowrap", text: `TRL ≥ ${g.trl}` }), h("span", { class: "block text-xs text-muted-foreground-1", text: g.trl_arti }),
          h("span", { class: "mt-1 block whitespace-nowrap", text: `IRL ≥ ${g.irl}` }), h("span", { class: "block text-xs text-muted-foreground-1", text: g.irl_arti })),
        h("td", { class: "align-top" }, h("ul", { class: "space-y-2 text-sm" }, dok), h("p", { class: "mt-1 text-xs text-muted-foreground-1", text: cara })),
        h("td", { class: "align-top" }, ok ? badge("Lolos", "ok") : g.no === berikut ? badge("Berikutnya", "pending") : badge("Belum", "neutral"))));
    }
  }
  return lipatan("h-jalur", "Jalur gate", `${lolos} dari 5 gate lolos${berikut ? `; berikutnya Gate ${berikut} (diberi bingkai)` : ""}. CRL adalah gate tertinggi yang lolos berurutan.`,
    scrollRegion(h("div", { class: "overflow-x-auto" }, h("table", { class: "tbl w-full" },
      h("caption", { class: "sr-only", text: "Jalur gate per zona" }),
      h("thead", {}, h("tr", {}, ["Gate", "Syarat", "Dokumen gate", "Status"].map((c) => h("th", { scope: "col", text: c })))),
      h("tbody", {}, baris))), "Jalur gate per zona"), true);
}

// ── Tangga TRL dan IRL ──
export function renderTangga(ins, hasil) {
  const baris = (label, nama, rata, tercapai, catatan) => h("li", { class: "grid items-center gap-x-4 gap-y-1 border-b border-line-2 py-3 last:border-0 sm:grid-cols-[4rem_minmax(0,1fr)_10rem_auto]" },
    h("span", { class: "text-sm font-semibold", text: label }),
    h("div", { class: "min-w-0" },
      h("p", { class: "text-sm leading-6", text: nama }),
      catatan ? h("p", { class: "text-xs text-muted-foreground-1", text: catatan }) : null),
    h("div", { class: "flex items-center gap-2" }, batang(rata, `${label}: rata-rata capaian ${persen(rata)}`),
      h("span", { class: "w-20 shrink-0 text-xs text-muted-foreground-1", text: persen(rata) })),
    h("span", { class: "sm:justify-self-end" }, tercapai ? badge("Tercapai", "ok") : badge("Belum", "neutral")));
  const trl = [...ins.trl].reverse().map((t) => baris(`TRL ${t.tingkat}`, t.nama, hasil.rata_trl[t.tingkat], hasil.trl_tercapai[t.tingkat],
    hasil.rata_trl[t.tingkat] > 0 ? `daftar ${hasil.daftar_trl[t.tingkat] === "padanan" ? "padanan layanan dan sosial humaniora" : "teknologi dan produk"}` : ""));
  const irl = [...ins.irl].reverse().map((r) => baris(`IRL ${r.tingkat}`, `${r.nama} (${r.nama_en})`, hasil.rata_irl[r.tingkat], hasil.irl_tercapai[r.tingkat],
    hasil.rata_irl[r.tingkat] > 0 ? `daftar ${(hasil.daftar_irl || [])[r.tingkat] === "padanan" ? "padanan layanan dan sosial humaniora" : "teknologi dan produk"}` : ""));
  return lipatan("h-tangga", "Tangga kesiapan TRL dan IRL", `TRL ${hasil.trl} dan IRL ${hasil.irl}; tingkat tercapai bila rata-rata capaiannya minimal ${ins.ambang} persen (aturan TKT-Meter).`,
    h("div", { class: "space-y-4" },
      h("div", { class: "card p-5" }, h("h3", { class: "font-semibold", text: `Kesiapan teknis (TRL ${hasil.trl})` }), h("ol", { class: "mt-2" }, trl)),
      h("div", { class: "card p-5" }, h("h3", { class: "font-semibold", text: `Kesiapan inovasi (IRL ${hasil.irl})` }), h("ol", { class: "mt-2" }, irl))));
}

// ── Kekurangan menuju gate berikutnya ──
export function renderKekurangan(ins, hasil) {
  const kr = hasil.kekurangan;
  if (!kr) {
    return h("section", { class: "alert alert-success", "aria-label": "Kekurangan" }, "Semua gate sudah lolos: Pusat Riset berada pada komersialisasi penuh.");
  }
  const k = kamus(ins);
  const kelompok = (judulnya, isi, kosong) => h("div", { class: "card p-5" },
    h("h3", { class: "text-sm font-semibold", text: judulnya }),
    isi.length
      ? h("ul", { class: "mt-2 space-y-1.5 text-sm leading-6" }, isi.map((x) => h("li", { class: "flex gap-2" }, icon("x", "mt-1 size-3.5 shrink-0 text-red-600 dark:text-red-400"), h("span", { text: x }))))
      : h("p", { class: "mt-2 flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300" }, icon("check-circle", "size-4"), kosong));
  const skema = kr.skema.map((kode) => k.skema[kode]).filter(Boolean);
  const ringkas = `Syarat TRL ≥ ${kr.syarat_trl} dan IRL ≥ ${kr.syarat_irl}. Belum terpenuhi: ${kr.trl_belum.length} tingkat TRL, ${kr.irl_belum.length} tingkat IRL, ${kr.dokumen_belum.length} dokumen.`;
  return lipatan("h-kurang", `Menuju Gate ${kr.gate} ${kr.nama_gate}`, ringkas, h("div", {},
    h("div", { class: "grid gap-4 md:grid-cols-3" },
      kelompok("Tingkat TRL yang belum tercapai", kr.trl_belum.map((t) => `TRL ${t}`), "TRL sudah memenuhi syarat."),
      kelompok("Tingkat IRL yang belum tercapai", kr.irl_belum.map((t) => `IRL ${t}`), "IRL sudah memenuhi syarat."),
      kelompok(`Dokumen yang belum ada${kr.jalur_dokumen === "padanan" ? " (jalur layanan dan sosial humaniora)" : kr.jalur_dokumen === "umum" ? " (jalur teknologi dan produk)" : kr.jalur_dokumen === "keduanya" ? " (cukup salah satu)" : ""}`,
        kr.dokumen_belum.map((d) => (k.dokumen[d] || d).replace(/^Gate \d+: /, "")), "Dokumen gate lengkap.")),
    kr.indikator_rendah.length
      ? h("div", { class: "fold mt-4" }, h("details", {},
        h("summary", {}, h("span", { text: `Indikator dengan capaian di bawah ${ins.ambang} persen (${kr.indikator_rendah.length})` }), icon("chevron-down", "fold-chevron")),
        h("div", { class: "fold-body" }, h("ul", { class: "list-disc space-y-1 ps-5 text-sm leading-6" }, kr.indikator_rendah.map((d) => h("li", { text: k.teks[d] || d }))))))
      : null,
    skema.length
      ? h("div", { class: "mt-4" },
        h("h3", { class: "mb-2 text-sm font-semibold", text: "Skema kolaborasi pada gate ini" }),
        h("ul", { class: "grid gap-3 sm:grid-cols-2" }, skema.map((s) => h("li", { class: "card p-4" },
          h("p", { class: "text-xs font-semibold text-muted-foreground-1", text: `${s.kode}, zona ${s.zona.toLowerCase()}` }),
          h("p", { class: "mt-0.5 font-semibold", text: s.nama }),
          h("dl", { class: "mt-2 space-y-1 text-xs leading-5" },
            h("div", {}, h("dt", { class: "inline font-semibold", text: "Profil target: " }), h("dd", { class: "inline", text: s.profil_target })),
            h("div", {}, h("dt", { class: "inline font-semibold", text: "Modalitas: " }), h("dd", { class: "inline", text: s.modalitas })),
            h("div", {}, h("dt", { class: "inline font-semibold", text: "Target luaran: " }), h("dd", { class: "inline", text: s.target_luaran })))))))
      : null));
}

// ── Katsinov (pelengkap; tidak mengubah CRL) ──
export function renderKatsinov(ins, hasil) {
  const k = ins.katsinov, r = hasil.katsinov;
  if (!k || !r) return null;
  const nama = Object.fromEntries(k.aspek.map((a) => [a.kode, a.nama]));
  const baris = (label, rata, tanda) => h("li", { class: "grid items-center gap-x-4 gap-y-1 border-b border-line-2 py-2.5 last:border-0 sm:grid-cols-[minmax(0,1fr)_10rem_auto]" },
    h("span", { class: "text-sm", text: label }),
    h("div", { class: "flex items-center gap-2" }, batang(rata, `${label}: rata-rata capaian ${persen(rata)}`),
      h("span", { class: "w-20 shrink-0 text-xs text-muted-foreground-1", text: persen(rata) })),
    h("span", { class: "sm:justify-self-end" }, tanda || null));
  const ringkas = r.diukur
    ? `Katsinov ${r.tingkat}; aspek terlemah ${(nama[r.aspek_terlemah] || "").toLowerCase()}. Tidak mengubah CRL.`
    : `Belum diukur: memerlukan TRL minimal ${r.syarat_trl}, TRL saat ini ${hasil.trl}.`;
  return lipatan("h-katsinov", "Kesiapan inovasi Katsinov", ringkas, h("div", { class: "space-y-4" },
    r.diukur ? null : h("p", { class: "alert alert-info text-sm", text: `Indikator Katsinov dihitung setelah TRL produk atau kegiatan unggulan mencapai ${r.syarat_trl}.` }),
    h("div", { class: "card p-5" }, h("h3", { class: "font-semibold", text: "Kelompok tingkat" }),
      h("ol", { class: "mt-2" }, k.kelompok.map((g, i) => baris(`Kelompok ${g} (Katsinov ${i + 2})`, r.rata_kelompok[i],
        r.diukur ? (r.tingkat >= i + 2 ? badge("Tercapai", "ok") : badge("Belum", "neutral")) : null)))),
    h("div", { class: "card p-5" }, h("h3", { class: "font-semibold", text: "Rata-rata per aspek" }),
      h("ol", { class: "mt-2" }, r.rata_aspek.map((a) => baris(nama[a.kode] || a.kode, a.rata,
        a.kode === r.aspek_terlemah ? badge("Terlemah", "pending") : null))))));
}

// ── Profil kesiapan inovasi (pelengkap; tidak mengubah CRL) ──
export function renderProfilInovasi(ins, hasil) {
  const p = ins.profil_inovasi, r = hasil.profil_inovasi;
  if (!p || !r) return null;
  const ringkas = r.terisi
    ? `Rata-rata tingkat ${r.rata.toFixed(1)} dari 9; titik lemah ${(p.dimensi.find((d) => d.kode === r.titik_lemah) || {}).nama || ""}. Tidak mengubah CRL.`
    : "Belum diisi.";
  return lipatan("h-profil-inovasi", "Profil kesiapan inovasi", ringkas,
    h("div", { class: "card p-5" }, h("ol", {}, p.dimensi.map((d) => {
      const v = r.tingkat[d.kode] || 0;
      const pilihan = d.pilihan.find((x) => x.capaian === v);
      return h("li", { class: "grid items-center gap-x-4 gap-y-1 border-b border-line-2 py-3 last:border-0 sm:grid-cols-[minmax(0,1fr)_10rem_auto]" },
        h("div", { class: "min-w-0" }, h("p", { class: "text-sm font-semibold", text: d.nama }),
          h("p", { class: "text-xs text-muted-foreground-1", text: pilihan ? pilihan.teks : "Belum dipilih" })),
        h("div", { class: "flex items-center gap-2" },
          h("progress", { class: "meter", value: String(v), max: "9", "aria-label": `${d.nama}: tingkat ${v} dari 9` }),
          h("span", { class: "w-20 shrink-0 text-xs text-muted-foreground-1", text: v ? `tingkat ${v}/9` : "belum" })),
        h("span", { class: "sm:justify-self-end" }, d.kode === r.titik_lemah ? badge("Titik lemah", "pending") : null));
    }))));
}

// Rapor lengkap: ringkasan, jalur gate, tangga, kekurangan, serta Katsinov dan profil bila ada.
export function renderHasil(ins, hasil, dokumen) {
  return h("div", { class: "space-y-4" },
    h("div", { class: "pb-4" }, renderRingkasan(ins, hasil)),
    renderJalurGate(ins, hasil, dokumen),
    renderKekurangan(ins, hasil),
    renderTangga(ins, hasil),
    renderKatsinov(ins, hasil),
    renderProfilInovasi(ins, hasil),
    h("p", { class: "text-xs text-muted-foreground-1", text: `Dihitung dengan aturan versi ${hasil.versi_aturan}.` }));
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
