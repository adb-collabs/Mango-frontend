import "../common.js";
import * as api from "../api.js";
import * as session from "../session.js";
import { badge, enrollmentBadge, formatDate, formatDateTime, h, mount, toast } from "../ui.js";
import { confirmDialog } from "../admin/dialog.js";
import { actionsFor } from "../admin/enrollment-actions.js";
import { PERAN, labelPeran } from "../auth.js";
import { BTN, BTN_DANGER, CARD, avatar, badgePeran, errorState, link, loadingState, orDash, select, startAdmin, table } from "../admin/kit.js";

const METODE = { password: "Email dan kata sandi", google: "Google" };

// Nama ringkas perangkat dari User-Agent, hanya sebagai keterangan untuk admin. Urutan penting:
// Edge dan Opera juga menyebut Chrome, dan Chrome juga menyebut Safari.
const PERAMBAN = [[/Edg(e|A|iOS)?\//, "Edge"], [/OPR\/|Opera/, "Opera"], [/Firefox\/|FxiOS\//, "Firefox"], [/Chrome\/|CriOS\//, "Chrome"], [/Safari\//, "Safari"]];
const SISTEM = [[/Android/, "Android"], [/iPhone|iPad|iPod/, "iOS"], [/Windows/, "Windows"], [/Mac OS X|Macintosh/, "macOS"], [/Linux|X11/, "Linux"]];
function perangkat(ua) {
  if (!ua) return "Tidak diketahui";
  const cari = (daftar) => (daftar.find(([re]) => re.test(ua)) || [])[1];
  const b = cari(PERAMBAN), s = cari(SISTEM);
  return b && s ? `${b} di ${s}` : b || s || "Peramban lain";
}
const id = new URLSearchParams(location.search).get("id") || "";
const state = document.getElementById("state");
const content = document.getElementById("content");

if (await startAdmin("pengguna", { superadmin: true })) await load();

async function load() {
  if (!id) {
    mount(state, errorState("Pengguna tidak ditentukan."));
    return;
  }
  mount(state, loadingState());
  try {
    const res = await api.get("/admin/users/" + encodeURIComponent(id));
    mount(state);
    render(res);
  } catch (e) {
    mount(content);
    mount(state, errorState(e.status === 404 ? "Pengguna tidak ditemukan." : e.message, e.status === 404 ? null : load));
  }
}

function dl(rows) {
  return h("dl", { class: "grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2" }, rows.map(([k, v]) =>
    h("div", {}, h("dt", { class: "text-sm font-semibold text-muted-foreground-1", text: k }), h("dd", { class: "mt-0.5" }, v))));
}

function render({ user: u, sessions, max_sessions: batas }) {
  const sesi = sessions || [];
  const self = (session.getUser() || {}).id === u.id;
  const change = () => load();

  const toggleActive = () => confirmDialog({
    title: u.is_active ? "Nonaktifkan akun?" : "Aktifkan akun?",
    message: u.is_active
      ? `${u.name} langsung keluar dari semua sesi dan tidak dapat masuk sampai akunnya diaktifkan lagi.`
      : `${u.name} dapat masuk lagi.`,
    confirmLabel: u.is_active ? "Nonaktifkan" : "Aktifkan",
    danger: u.is_active,
    onConfirm: async () => {
      await api.post(`/admin/users/${encodeURIComponent(u.id)}/toggle-active`);
      toast(u.is_active ? `Akun ${u.name} dinonaktifkan.` : `Akun ${u.name} diaktifkan.`);
    },
  }).then((ok) => ok && change());

  const revokeSessions = () => confirmDialog({
    title: "Keluarkan dari semua perangkat?",
    message: self
      ? "Semua sesi akun Anda diakhiri, termasuk sesi ini. Anda perlu masuk lagi."
      : `${u.name} keluar dari semua perangkat dan perlu masuk lagi. Akunnya tetap aktif.`,
    confirmLabel: "Keluarkan",
    danger: true,
    onConfirm: async () => {
      await api.post(`/admin/users/${encodeURIComponent(u.id)}/revoke-sessions`);
      toast(`${u.name} dikeluarkan dari semua perangkat.`);
    },
  }).then((ok) => ok && change());

  const AKIBAT = {
    user: `${u.name} kehilangan akses ke panel ACC.`,
    diracc: `${u.name} akan dapat membaca rekap dan isian CRL, mengunduh CSV, dan memberi masukan, tanpa akses ke akun, penautan, kode undangan, dan daftar Pusat Riset.`,
    superadmin: `${u.name} akan memegang seluruh panel ACC: akun dan peran, penautan, kode undangan, daftar Pusat Riset, serta rekap CRL dan masukan.`,
  };
  const roleSel = select(PERAN, u.role, { class: "select w-auto", disabled: self, "aria-label": "Peran" });
  const roleBtn = h("button", { type: "button", class: BTN, disabled: true, text: "Ubah peran" });
  roleSel.addEventListener("change", () => { roleBtn.disabled = self || roleSel.value === u.role; });
  const changeRole = () => {
    const role = roleSel.value;
    return confirmDialog({
      title: `Jadikan ${labelPeran(role)}?`,
      message: AKIBAT[role],
      confirmLabel: `Jadikan ${labelPeran(role)}`,
      danger: role === "user",
      onConfirm: async () => {
        await api.post(`/admin/users/${encodeURIComponent(u.id)}/change-role`, { role });
        toast(`${u.name} sekarang ${labelPeran(role)}.`);
      },
    }).then((ok) => ok && change());
  };
  roleBtn.addEventListener("click", changeRole);

  const enrollmentCard = (e) => h("li", { class: `${CARD} p-4` },
    h("div", { class: "flex flex-wrap items-center justify-between gap-2" },
      h("h3", { class: "font-display text-xl font-medium", text: e.poksi_nama || "Belum tertaut ke Pusat Riset" }), enrollmentBadge(e)),
    h("p", { class: "mt-1 text-sm text-muted-foreground-1", text: `Mendaftar ${formatDate(e.enrolled_at)}${e.used_invite_code ? `; kode ${e.used_invite_code}` : ""}.` }),
    e.status === "approved" && e.approved_at ? h("p", { class: "text-sm text-muted-foreground-1", text: `Ditautkan ${formatDate(e.approved_at)}.` }) : null,
    h("div", { class: "mt-4" }, actionsFor(e, u.name, change)));

  mount(content,
    h("section", { "aria-labelledby": "h-profil", class: `${CARD} p-5` },
      h("div", { class: "flex flex-wrap items-center justify-between gap-3" },
        h("div", { class: "flex items-center gap-4" }, avatar(u.name, "size-14 text-base"), h("h2", { id: "h-profil", class: "font-display text-3xl font-medium tracking-tight", text: u.name })),
        h("div", { class: "flex flex-wrap items-center gap-2" }, badgePeran(u.role), u.is_active ? badge("Aktif", "ok") : badge("Nonaktif", "danger"))),
      h("div", { class: "mt-4" }, dl([
        ["Email", u.email],
        ["Afiliasi", orDash(u.affiliation)],
        ["Metode masuk", (u.auth_methods || []).map((m) => METODE[m] || m).join(", ") || "—"],
          ["Terdaftar", formatDateTime(u.created_at)],
        ["Diperbarui", formatDateTime(u.updated_at)],
      ])),
      h("div", { class: "mt-5 flex flex-wrap items-center gap-2 border-t border-layer-line pt-4" },
        h("button", { type: "button", class: u.is_active ? BTN_DANGER : BTN, disabled: self, on: { click: toggleActive }, text: u.is_active ? "Nonaktifkan akun" : "Aktifkan akun" }),
        h("div", { class: "flex flex-wrap items-center gap-2" }, roleSel, roleBtn),
        self ? h("p", { class: "text-xs text-muted-foreground-1", text: "Ini akun Anda: status dan peran tidak dapat diubah dari sini." }) : null)),
    h("section", { "aria-labelledby": "h-sesi" },
      h("div", { class: "mb-3 flex flex-wrap items-center justify-between gap-3" },
        h("h2", { id: "h-sesi", class: "font-display text-2xl font-medium tracking-tight", text: "Perangkat yang sedang masuk" }),
        h("button", { type: "button", class: BTN_DANGER, disabled: sesi.length === 0, on: { click: revokeSessions }, text: "Keluarkan dari semua perangkat" })),
      h("p", { class: "mb-3 text-sm text-muted-foreground-1", text: `Satu akun dapat aktif di paling banyak ${batas} perangkat. Masuk di perangkat berikutnya mengakhiri sesi yang paling lama tidak dipakai.` }),
      u.sessions_evicted > 0
        ? h("p", { id: "sesi-tergeser", class: "alert alert-info mb-3", text: `Sesi akun ini sudah ${u.sessions_evicted} kali tergeser oleh login di perangkat lain, terakhir ${formatDateTime(u.last_evicted_at)}. Angka yang terus bertambah dapat menandakan akun dipakai di lebih dari ${batas} perangkat.` })
        : null,
      sesi.length
        ? table("Perangkat yang sedang masuk", ["Perangkat", "Alamat IP", "Masuk", "Terakhir aktif"],
          sesi.map((s) => [h("span", { title: s.user_agent || "", text: perangkat(s.user_agent) }), orDash(s.ip), formatDateTime(s.created_at), formatDateTime(s.last_seen_at)]))
        : h("p", { class: "text-sm text-muted-foreground-1", text: "Tidak sedang masuk di perangkat mana pun." })),
    h("section", { "aria-labelledby": "h-enroll" },
      h("h2", { id: "h-enroll", class: "mb-3 font-display text-2xl font-medium tracking-tight", text: "Pusat Riset" }),
      u.enrollments.length
        ? h("ul", { class: "grid gap-3 md:grid-cols-2" }, u.enrollments.map(enrollmentCard))
        : h("p", { class: "text-sm text-muted-foreground-1", text: "Belum terdaftar." })));
}
