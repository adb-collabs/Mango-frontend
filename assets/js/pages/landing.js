import "../common.js";
import * as api from "../api.js";
import * as session from "../session.js";
import { isStaf } from "../auth.js";
import { h, mount } from "../ui.js";

// Pengguna yang sudah masuk melihat jalan pintas ke formulir atau panel, menggantikan tombol masuk dan daftar.
if (session.isLoggedIn()) {
  const u = session.getUser() || {};
  const staf = isStaf(u.role);
  mount(document.getElementById("cta-header"),
    h("a", { href: api.withBase(staf ? "/admin/crl/" : "/formulir/"), class: "btn btn-primary btn-sm", text: staf ? "Panel ACC" : "Buka formulir" }));
}
