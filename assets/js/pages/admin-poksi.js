import "../common.js";
import * as api from "../api.js";
import { formatDateShort, h, mount, setBusy, showFormError, toast } from "../ui.js";
import { emptyState, errorState, loadingState, startAdmin, table } from "../admin/kit.js";

const state = document.getElementById("state");
const list = document.getElementById("list");
const form = document.getElementById("form");
const nama = document.getElementById("nama");
const errBox = document.getElementById("form-error");
const btn = document.getElementById("submit");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  showFormError(errBox, "");
  const v = nama.value.trim();
  if (v.length < 2) return showFormError(errBox, "Nama Pusat Riset minimal 2 karakter.");
  setBusy(btn, true, "Menyimpan...");
  try {
    await api.post("/admin/poksi", { nama: v });
    toast(`${v} ditambahkan.`);
    nama.value = "";
    await load();
  } catch (err) {
    showFormError(errBox, err.message);
  }
  setBusy(btn, false);
});

if (await startAdmin("poksi", { superadmin: true })) await load();

async function load() {
  mount(state, loadingState());
  try {
    const res = await api.get("/admin/poksi");
    mount(state);
    mount(list, res.poksi.length
      ? table("Daftar Pusat Riset", ["Nama", "Ditambahkan"], res.poksi.map((p) => [p.nama, h("span", { class: "whitespace-nowrap", text: formatDateShort(p.created_at) })]))
      : emptyState("Belum ada Pusat Riset."));
  } catch (e) {
    mount(state, errorState(e.message, load));
  }
}
