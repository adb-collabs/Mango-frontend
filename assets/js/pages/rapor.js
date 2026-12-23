import "../common.js";
import * as api from "../api.js";
import * as auth from "../auth.js";
import { formatDateTime, h, mount } from "../ui.js";
import { renderHasil, renderMasukan } from "../crl-view.js";

document.querySelector('[data-nav="rapor"]')?.setAttribute("aria-current", "page");
const subjudul = document.getElementById("subjudul");
const state = document.getElementById("state");

if (auth.requireLogin()) {
  try {
    const [i, a] = await Promise.all([api.get("/instrumen"), api.get("/asesmen/saya")]);
    const as = a.asesmen;
    if (!as.hasil) {
      subjudul.textContent = `${a.poksi_nama || "Pusat Riset"}: formulir belum pernah dikirim.`;
      mount(state, h("p", { class: "alert alert-info" }, "CRL dihitung saat formulir dikirim. ",
        h("a", { href: api.withBase("/formulir/"), class: "link", text: "Buka formulir" })));
    } else {
      subjudul.textContent = `${a.poksi_nama || "Pusat Riset"}, dikirim ${formatDateTime(as.dikirim_at)}.`;
      if (as.status !== "terkirim") {
        mount(state, h("p", { class: "alert alert-info" }, "Formulir sedang disunting; rapor ini dari pengiriman terakhir dan diperbarui saat formulir dikirim ulang. ",
          h("a", { href: api.withBase("/formulir/"), class: "link", text: "Lanjutkan formulir" })));
      }
      mount(document.getElementById("hasil"), renderHasil(i.instrumen, as.hasil, as.dokumen || {}));
      document.getElementById("masukan-box").hidden = false;
      mount(document.getElementById("masukan"), renderMasukan(as.masukan));
    }
  } catch (e) {
    mount(state, h("div", { role: "alert", class: "alert alert-error", text: e.message }));
  }
}
