import "../common.js";
import * as api from "../api.js";
import { badge, formatDateShort, h, mount, toast } from "../ui.js";
import { BTN, emptyState, errorState, link, loadingState, orDash, startAdmin, table } from "../admin/kit.js";

const state = document.getElementById("state");
const list = document.getElementById("list");
const STATUS = { belum: ["Belum mulai", "neutral"], draf: ["Draf", "pending"], terkirim: ["Terkirim", "ok"] };

if (await startAdmin("crl")) {
  mount(document.getElementById("actions"), h("button", { type: "button", class: BTN, on: { click: unduh }, text: "Unduh rekap CSV" }));
  await load();
}

async function unduh() {
  try {
    await api.download("/admin/crl.csv", "rekap-crl-pusat-riset.csv");
  } catch (e) {
    toast(e.message, "error");
  }
}

async function load() {
  mount(state, loadingState());
  try {
    const res = await api.get("/admin/crl");
    mount(state);
    render(res.rekap);
  } catch (e) {
    mount(state, errorState(e.message, load));
  }
}

function render(rows) {
  if (!rows.length) {
    mount(list, emptyState("Belum ada Pusat Riset. Tambahkan di halaman Pusat Riset."));
    return;
  }
  // TRL dan IRL ditampilkan sebagai isian Pusat Riset dan hasil pemeriksaan ACC; CRL hanya dari penetapan ACC.
  mount(list, table("Rekap CRL Pusat Riset", ["Pusat Riset", "Status", "Produk atau kegiatan unggulan", "TRL diisi", "IRL diisi", "TRL terverifikasi", "IRL terverifikasi", "CRL", "Dikirim", "Masukan"],
    rows.map((r) => {
      const [label, tone] = STATUS[r.status] || [r.status, "neutral"];
      const p = r.penetapan;
      return [
        r.asesmen_id ? link(`/admin/crl-detail/?id=${encodeURIComponent(r.asesmen_id)}`, r.poksi.nama) : h("span", { text: r.poksi.nama }),
        badge(label, tone),
        orDash(r.unggulan),
        r.hasil ? String(r.hasil.trl) : "—",
        r.hasil ? String(r.hasil.irl) : "—",
        p ? String(p.trl) : "—",
        p ? String(p.irl) : "—",
        p ? h("span", { class: "font-semibold", text: p.kode_crl }) : (r.status === "terkirim" ? badge("Belum ditetapkan", "pending") : "—"),
        h("span", { class: "whitespace-nowrap", text: r.dikirim_at ? formatDateShort(r.dikirim_at) : "—" }),
        r.ada_masukan ? badge("Sudah", "ok") : (r.status === "terkirim" ? badge("Belum", "pending") : "—"),
      ];
    })));
}
