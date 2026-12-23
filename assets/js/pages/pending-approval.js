import "../common.js";
import * as api from "../api.js";
import * as auth from "../auth.js";

if (auth.requireLogin()) {
  const message = document.getElementById("message");
  try {
    const me = await auth.loadMe();
    const e = me.enrollments[0];
    if (!e) {
      api.goReplace("/enroll/");
    } else if (e.akses === "penuh") {
      api.goReplace("/formulir/");
    } else {
      message.textContent = "Akun Anda menunggu ACC menautkannya ke Pusat Riset. Setelah ditautkan, formulir CRL Pusat Riset dapat dibuka.";
    }
  } catch (err) {
    message.textContent = err.message;
  }
}
