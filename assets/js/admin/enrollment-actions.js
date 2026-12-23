// Aksi admin atas satu enrollment, dipakai halaman Pendaftaran dan Detail pengguna.
// Semua aksi mengembalikan promise<boolean>: true = data berubah (pemanggil memuat ulang).
import * as api from "../api.js";
import { h, toast } from "../ui.js";
import { BTN, BTN_DANGER, field, select } from "./kit.js";
import { confirmDialog, modal } from "./dialog.js";
import { daftarPoksi } from "./poksi.js";

export async function approve(e, nama) {
  const ps = await daftarPoksi();
  if (!ps.length) {
    toast("Belum ada Pusat Riset. Tambahkan dulu di halaman Pusat Riset.", "error");
    return false;
  }
  const pilih = select([["", "Pilih Pusat Riset"], ...ps.map((p) => [p.id, p.nama])], e.poksi_id || "");
  return modal({
    title: "Tautkan ke Pusat Riset",
    description: `${nama} akan mengisi formulir CRL Pusat Riset yang dipilih.`,
    content: field("pilih-poksi", "Pusat Riset", pilih),
    confirmLabel: "Tautkan",
    onSubmit: async () => {
      if (!pilih.value) throw new Error("Pilih Pusat Riset lebih dulu.");
      await api.post(`/admin/enrollments/${encodeURIComponent(e.id)}/approve`, { poksi_id: pilih.value });
      toast(`${nama} ditautkan ke ${pilih.selectedOptions[0].textContent}.`);
    },
  });
}

export function revoke(e, nama) {
  return confirmDialog({
    title: "Lepas tautan Pusat Riset?",
    message: `${nama} tidak dapat membuka formulir sampai ditautkan lagi. Isian Pusat Riset tetap tersimpan.`,
    confirmLabel: "Lepas tautan",
    danger: true,
    onConfirm: async () => {
      await api.post(`/admin/enrollments/${encodeURIComponent(e.id)}/revoke`);
      toast(`Tautan ${nama} dilepas.`);
    },
  });
}

// Tombol aksi sesuai status. onChange dipanggil setelah data berubah.
export function actionsFor(e, nama, onChange) {
  const run = (fn) => async () => { if (await fn(e, nama)) onChange(); };
  // Nama aksesibel menyebut orangnya: tanpa itu, tiap baris berisi tombol "Tautkan" yang identik.
  const btn = (cls, text, fn) => h("button", { type: "button", class: cls, "aria-label": `${text} ${nama}`, on: { click: run(fn) }, text });
  const out = [];
  out.push(btn(BTN, e.status === "approved" ? "Pindahkan" : "Tautkan", approve));
  if (e.status !== "pending") out.push(btn(BTN_DANGER, "Lepas", revoke));
  return h("div", { class: "flex flex-wrap gap-2" }, out);
}
