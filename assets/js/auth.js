import * as api from "./api.js";
import * as session from "./session.js";

// Memastikan ada token; bila tidak, pindah ke halaman masuk. Mengembalikan true bila lanjut.
export function requireLogin() {
  if (session.isLoggedIn()) return true;
  api.goReplace("/login/");
  return false;
}

// Peran akun dan labelnya. Dir ACC membaca panel CRL dan memberi masukan; Superadmin memegang seluruh panel ACC.
export const PERAN = [["user", "Pengurus Pusat Riset"], ["diracc", "Dir ACC"], ["superadmin", "Superadmin"]];
export const labelPeran = (role) => (PERAN.find(([v]) => v === role) || [])[1] || role;
export const isStaf = (role) => role === "diracc" || role === "superadmin";

// Halaman panel ACC: harus masuk dan berperan staf (Superadmin bila superadmin = true). Cache pengguna bisa basi
// (peran baru diubah), jadi bila cache tidak memenuhi, peran disegarkan dari /me sebelum menyingkirkan pengguna.
// Penegakan sebenarnya tetap di backend (RequireStaf/RequireSuperadmin menjawab 403); ini hanya agar pengguna tanpa
// akses tidak melihat kerangka halaman. Dir ACC yang membuka halaman Superadmin dibawa ke rekap CRL.
export async function requireStaf({ superadmin = false } = {}) {
  if (!requireLogin()) return null;
  const cukup = (u) => u && (superadmin ? u.role === "superadmin" : isStaf(u.role));
  let user = session.getUser();
  if (!cukup(user)) {
    try { user = (await loadMe({ noFollow: true })).user; } catch { user = null; }
  }
  if (cukup(user)) return user;
  api.goReplace(user && isStaf(user.role) ? "/admin/crl/" : "/formulir/");
  return null;
}

// Halaman tamu (login, daftar): bila sudah punya token, kirim ke tujuan yang ditentukan backend.
export async function redirectIfLoggedIn() {
  if (!session.isLoggedIn()) return false;
  try {
    const me = await api.get("/me", { noFollow: true });
    session.setUser(me.user);
    api.goReplace(api.safePath(me.redirect) || "/formulir/");
    return true;
  } catch {
    session.clear(); // token tidak berlaku lagi
    return false;
  }
}

// Menyimpan sesi dari respons login atau daftar lalu menuju `redirect` dari backend.
export function startSession(resp) {
  session.setSession(resp.token, resp.user);
  api.go(api.safePath(resp.redirect) || "/formulir/");
}

export async function logout() {
  // Backend mengakhiri sesi milik token ini; bila gagal dijangkau, token tetap dibuang dari peramban.
  try { await api.post("/logout"); } catch { /* lanjut keluar di sisi peramban */ }
  session.clear();
  api.go("/login/");
}

// Memuat /me (menyegarkan cache pengguna). Penegakan tetap di backend.
export async function loadMe(opts) {
  const me = await api.get("/me", opts);
  if (me && me.user) session.setUser(me.user);
  return me;
}
