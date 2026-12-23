import "../common.js";
import * as api from "../api.js";
import * as session from "../session.js";
import { h, mount } from "../ui.js";

// Pengguna yang sudah masuk melihat jalan pintas ke formulir atau panel, menggantikan tombol masuk dan daftar.
if (session.isLoggedIn()) {
  const u = session.getUser() || {};
  const path = u.role === "admin" ? "/admin/crl/" : "/formulir/";
  mount(document.getElementById("cta-header"),
    h("a", { href: api.withBase(path), class: "btn btn-primary btn-sm", text: u.role === "admin" ? "Panel ACC" : "Buka formulir" }));
}
