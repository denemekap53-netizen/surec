// Giriş, çıkış ve oturum geri yükleme
import { enterApp } from "./navigation.js";
import { $, hideAlert, showAlert } from "../lib/dom.js";
import { clearSessionProfile, loadSessionProfile, saveSessionProfile } from "../lib/session.js";
import { supabase } from "../lib/supabase.js";
import { normalizeSlug } from "../lib/utils.js";
import { state } from "../state.js";

export function syncLoginRoleUI() {
  const role = $("loginRole")?.value;
  if (role === "ogrenci") {
    $("singleUserWrap")?.classList.add("hidden");
    $("studentUserWrap")?.classList.remove("hidden");
    syncStudentPreview();
  } else {
    $("singleUserWrap")?.classList.remove("hidden");
    $("studentUserWrap")?.classList.add("hidden");
    const labels = {
      super: ["Kullanıcı Adı", "superadmin"],
      il: ["İl Adı", "örn: rize"],
      ilce: ["İlçe Adı", "örn: merkez"],
      okul: ["Kurum Kodu", "örn: 123456"]
    };
    const [lbl, ph] = labels[role] || ["Kullanıcı Adı", ""];
    if ($("loginUserLabel")) $("loginUserLabel").textContent = lbl;
    if ($("loginUsername")) $("loginUsername").placeholder = ph;
  }
}

export function syncStudentPreview() {
  const k = normalizeSlug($("loginKurumKodu")?.value);
  const o = normalizeSlug($("loginOgrenciNo")?.value);
  if ($("studentPreview")) {
    $("studentPreview").textContent =
      k && o ? `Giriş yapılacak kullanıcı: ${k}_${o}` : "Giriş yapılacak kullanıcı: kurumkodu_ogrencino";
  }
}

function leaveApp(message = "") {
  clearSessionProfile();
  state.currentProfile = null;
  $("appScreen")?.classList.add("hidden");
  $("authScreen")?.classList.remove("hidden");
  hideAlert($("loginMsg"));
  if (message) showAlert($("loginMsg"), message);
}

// Oturum anahtarının sunucuda hâlâ geçerli olduğunu denetler; geçersizse girişe döner.
// Anahtar yoksa (veritabanı kurulumu henüz çalıştırılmamışsa) denetim yapılmaz.
export async function ensureSessionValid() {
  const token = state.currentProfile?.session_token;
  if (!token) return true;
  const { data, error } = await supabase.rpc("portal_me");
  if (state.currentProfile?.session_token !== token) return false;
  if (error) return true; // geçici ağ hatasında kullanıcıyı dışarı atma
  if (!data?.length) {
    leaveApp("Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.");
    return false;
  }
  state.currentProfile = { ...data[0], session_token: token };
  saveSessionProfile(state.currentProfile);
  return true;
}

export async function restoreSession() {
  const saved = loadSessionProfile();
  if (!saved?.is_active || !saved?.session_token) return;
  state.currentProfile = saved;
  if (await ensureSessionValid()) await enterApp();
}

export function initAuth() {
  $("loginRole")?.addEventListener("change", syncLoginRoleUI);
  $("loginKurumKodu")?.addEventListener("input", syncStudentPreview);
  $("loginOgrenciNo")?.addEventListener("input", syncStudentPreview);
  syncLoginRoleUI();

  $("loginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert($("loginMsg"));

    const role = $("loginRole").value;
    const password = $("loginPassword").value;
    const username = role === "ogrenci"
      ? `${normalizeSlug($("loginKurumKodu").value)}_${normalizeSlug($("loginOgrenciNo").value)}`
      : normalizeSlug($("loginUsername").value);

    if (!username || username === "_") {
      showAlert($("loginMsg"), "Lütfen giriş bilgilerini eksiksiz girin.");
      return;
    }

    $("btnLogin").disabled = true;
    try {
      const { data: rows, error } = await supabase.rpc("login_with_profile", {
        p_role: role,
        p_username: username,
        p_password: password
      });

      if (error) {
        showAlert($("loginMsg"), "Supabase giriş hatası: " + error.message);
        return;
      }
      if (!rows || !rows.length) {
        showAlert($("loginMsg"), "Rol, kullanıcı adı veya şifre hatalı.");
        return;
      }

      state.currentProfile = rows[0];
      saveSessionProfile(state.currentProfile);
      await enterApp();
    } finally {
      $("btnLogin").disabled = false;
    }
  });

  $("btnLogout")?.addEventListener("click", async () => {
    if (state.currentProfile?.session_token) await supabase.rpc("portal_logout");
    leaveApp();
  });
}
