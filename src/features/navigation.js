// Sol menü, sekme geçişi ve uygulamaya giriş
import { TAB_META } from "../constants/tabs.js";
import { loadAcademicYears, renderAcademicYears, syncActiveYearUI } from "./academic-years.js";
import { syncAnalysisDropdowns } from "./analysis/filters.js";
import { loadAnalysis } from "./analysis/index.js";
import { loadAnswerKeyForSelectedExam, syncAnswerKeyExamDropdown } from "./answer-key/index.js";
import { ensureSessionValid } from "./auth.js";
import { loadExams, renderExams, syncExamYearDropdowns } from "./exams.js";
import { loadResults, syncExamResultDropdowns } from "./results/index.js";
import { loadProfiles, renderProfiles } from "./users.js";
import { $ } from "../lib/dom.js";
import { state } from "../state.js";

export function openSidebar() {
  $("sidebar")?.classList.remove("-translate-x-full");
  $("sidebarOverlay")?.classList.remove("hidden");
}
export function closeSidebar() {
  $("sidebar")?.classList.add("-translate-x-full");
  $("sidebarOverlay")?.classList.add("hidden");
}

export async function enterApp() {
  $("authScreen")?.classList.add("hidden");
  $("appScreen")?.classList.remove("hidden");

  const isSuper = state.currentProfile?.role === "super";
  const isOkul = state.currentProfile?.role === "okul";

  if ($("sidebarUserName")) $("sidebarUserName").textContent = state.currentProfile.full_name || state.currentProfile.username;
  if ($("sidebarUserMeta")) $("sidebarUserMeta").textContent = state.currentProfile.username;
  if ($("sidebarRoleBadge")) $("sidebarRoleBadge").textContent = state.currentProfile.role;

  if ($("overviewRoleBadge")) $("overviewRoleBadge").textContent = state.currentProfile.role;
  if ($("ovUsername")) $("ovUsername").textContent = state.currentProfile.username || "-";
  if ($("ovLocation")) $("ovLocation").textContent = [state.currentProfile.il, state.currentProfile.ilce].filter(Boolean).join(" / ") || "-";
  if ($("ovKurum")) $("ovKurum").textContent = state.currentProfile.kurum_kodu || "-";
  if ($("ovOgrenciNo")) $("ovOgrenciNo").textContent = state.currentProfile.ogrenci_no || "-";
  if ($("resRoleScope")) $("resRoleScope").textContent = state.currentProfile.role || "-";

  if ($("navUsersBtn")) $("navUsersBtn").classList.toggle("hidden", !(isSuper || isOkul));
  if ($("createUserCard")) $("createUserCard").classList.toggle("hidden", !isSuper);
  if ($("roleFilter")) $("roleFilter").classList.toggle("hidden", !isSuper);
  if ($("profilesCardTitle")) $("profilesCardTitle").textContent = isOkul ? "Okul Öğrencileri" : "Kullanıcı Profilleri";
  if ($("profilesCardSubtitle")) $("profilesCardSubtitle").classList.toggle("hidden", !isOkul);

  if ($("createYearCard")) $("createYearCard").classList.toggle("hidden", !isSuper);
  if ($("yearsActionHeader")) $("yearsActionHeader").classList.toggle("hidden", !isSuper);

  if ($("createExamCard")) $("createExamCard").classList.toggle("hidden", !isSuper);
  if ($("examsActionHeader")) $("examsActionHeader").classList.toggle("hidden", !isSuper);
  if ($("btnSaveAnswerKey")) {
    $("btnSaveAnswerKey").disabled = !isSuper;
    $("btnSaveAnswerKey").classList.toggle("hidden", !isSuper);
  }
  if ($("btnGenerateBFromA")) {
    $("btnGenerateBFromA").disabled = !isSuper;
    $("btnGenerateBFromA").classList.toggle("hidden", !isSuper);
  }
  if ($("btnDeleteAnswerKey")) {
    $("btnDeleteAnswerKey").disabled = !isSuper;
    $("btnDeleteAnswerKey").classList.toggle("hidden", !isSuper);
  }
  if ($("answerKeySubtitle")) {
    $("answerKeySubtitle").textContent = isSuper
      ? "Seçilen sınav için A ve B kitapçığı cevaplarını düzenleyin · public.exam_answer_keys (Supabase)"
      : "Cevap anahtarı salt okunurdur. Sadece görüntüleyebilir ve yazdırabilirsiniz.";
  }
  if ($("uploadResultsCard")) $("uploadResultsCard").classList.toggle("hidden", !isSuper);
  if ($("btnDeleteExamResults")) $("btnDeleteExamResults").classList.toggle("hidden", !isSuper);

  const tasks = [loadAcademicYears(), loadExams()];
  if (isSuper || isOkul) tasks.push(loadProfiles());
  await Promise.allSettled(tasks);

  switchTab("overview");
}

export function switchTab(name) {
  const tabs = ["overview", "users", "years", "exams", "answer-key", "results", "analysis"];
  const canAccessUsers = state.currentProfile?.role === "super" || state.currentProfile?.role === "okul";
  const target = name === "users" && !canAccessUsers ? "overview" : name;

  document.querySelectorAll("nav button[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === target);
  });

  tabs.forEach((t) => {
    const el = $(`tab-${t}`);
    if (el) el.classList.toggle("hidden", t !== target);
  });

  const meta = TAB_META[target] || TAB_META.overview;
  if ($("pageTitle")) $("pageTitle").textContent = meta.title;
  if ($("pageSubtitle")) $("pageSubtitle").textContent = meta.subtitle;

  if (target === "users") {
    renderProfiles();
  } else if (target === "years") {
    renderAcademicYears();
  } else if (target === "exams") {
    syncExamYearDropdowns();
    renderExams();
  } else if (target === "answer-key") {
    syncAnswerKeyExamDropdown();
    loadAnswerKeyForSelectedExam();
  } else if (target === "results") {
    syncActiveYearUI();
    syncExamResultDropdowns();
    if ($("resExamCount")) $("resExamCount").textContent = String(state.exams.length);
    loadResults();
  } else if (target === "analysis") {
    syncAnalysisDropdowns();
    loadAnalysis();
  }

  closeSidebar();
}

export function initNavigation() {
  $("btnOpenSidebar")?.addEventListener("click", openSidebar);
  $("btnCloseSidebar")?.addEventListener("click", closeSidebar);
  $("sidebarOverlay")?.addEventListener("click", closeSidebar);

  document.querySelectorAll("nav button[data-tab]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const valid = await ensureSessionValid();
      if (!valid) return;
      switchTab(btn.dataset.tab);
    });
  });
}
