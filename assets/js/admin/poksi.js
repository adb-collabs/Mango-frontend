// Daftar Pusat Riset untuk pilihan di dialog admin (dimuat sekali per halaman).
import * as api from "../api.js";

let cache;
export async function daftarPoksi() {
  if (!cache) cache = api.get("/admin/poksi").then((r) => r.poksi);
  return cache;
}
export function lupakanPoksi() { cache = undefined; }
