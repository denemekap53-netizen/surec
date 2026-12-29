// Eğitim öğretim yılları
import { loadExams, syncExamYearDropdowns } from "./exams.js";
import { customConfirm } from "../lib/confirm.js";
import { $, escapeHtml, hideAlert, showAlert } from "../lib/dom.js";
import { supabase } from "../lib/supabase.js";
import { state } from "../state.js";

export function getActiveAcademicYear() {
  return state.academicYears.find((y) => y.is_active) || null;
}

export function syncActiveYearUI() {
  const active = getActiveAcademicYear();
  const label = active ? active.name : "-";
  if ($("sidebarActiveYearBadge")) $("sidebarActiveYearBadge").textContent = label;
  if ($("ovActiveYear")) $("ovActiveYear").textContent = label;
  if ($("resActiveYear")) $("resActiveYear").textContent = label;
}

export function getAcademicYearNameById(id, fallbackName = null) {
  if (fallbackName) return fallbackName;
  return state.academicYears.find((y) => String(y.id) === String(id))?.name || "-";
}

export async function loadAcademicYears() {
  const { data, error } = await supabase
    .from("academic_years")
    .select("*")
    .order("name", { ascending: false });

  if (error) {
    showAlert($("yearFormMsg"), "Supabase okuma hatası (academic_years): " + error.message);
    state.academicYears = [];
    renderAcademicYears();
    return;
  }

  state.academicYears = Array.isArray(data) ? data : [];
  renderAcademicYears();
}

export async function saveAcademicYearDirect(name, isActive) {
  const cleanName = String(name || "").trim();
  if (!cleanName) return { ok: false, message: "Dönem adı boş olamaz." };

  if (isActive) {
    const { error: clearErr } = await supabase
      .from("academic_years")
      .update({ is_active: false })
      .eq("is_active", true);
    if (clearErr) {
      return { ok: false, message: "Supabase aktif yıl sıfırlama hatası: " + clearErr.message };
    }
  }

  const { error } = await supabase
    .from("academic_years")
    .upsert({ name: cleanName, is_active: isActive }, { onConflict: "name" });

  if (error) {
    return { ok: false, message: "Supabase kayıt hatası (academic_years): " + error.message };
  }
  return { ok: true };
}

export function renderAcademicYears() {
  const isSuper = state.currentProfile?.role === "super";
  if ($("createYearCard")) $("createYearCard").classList.toggle("hidden", !isSuper);
  if ($("yearsActionHeader")) $("yearsActionHeader").classList.toggle("hidden", !isSuper);
  if ($("yearsCount")) $("yearsCount").textContent = `${state.academicYears.length} kayıt`;

  syncActiveYearUI();
  syncExamYearDropdowns();

  const tbody = $("yearsBody");
  if (!tbody) return;

  if (!state.academicYears.length) {
    tbody.innerHTML = `<tr><td colspan="${isSuper ? 3 : 2}" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Kayıt bulunamadı.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.academicYears.map((y) => {
    const badge = y.is_active
      ? `<span class="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400 border border-emerald-500/30">Aktif</span>`
      : `<span class="rounded-full px-2.5 py-0.5 text-xs font-medium" style="background: var(--surface-2); color: var(--muted);">Pasif</span>`;

    const actionCell = isSuper
      ? `<td class="py-2.5 px-3.5 text-right whitespace-nowrap space-x-1.5">
          ${!y.is_active ? `<button type="button" data-yr-activate="${escapeHtml(y.id)}" class="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 transition cursor-pointer">Aktif Yap</button>` : ""}
          ${!y.is_active ? `<button type="button" data-yr-del="${escapeHtml(y.id)}" class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 transition cursor-pointer">Sil</button>` : ""}
        </td>`
      : "";

    return `
      <tr class="hover:bg-sky-500/5 transition">
        <td class="py-2.5 px-3.5 font-mono font-semibold">${escapeHtml(y.name)}</td>
        <td class="py-2.5 px-3.5">${badge}</td>
        ${actionCell}
      </tr>
    `;
  }).join("");

  if (isSuper) {
    tbody.querySelectorAll("[data-yr-activate]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.yrActivate;
        const target = state.academicYears.find((y) => y.id === id);
        hideAlert($("yearFormMsg"));

        const { error: e1 } = await supabase.from("academic_years").update({ is_active: false }).eq("is_active", true);
        if (e1) { showAlert($("yearFormMsg"), "Supabase güncelleme hatası: " + e1.message); return; }

        const { error: e2 } = await supabase.from("academic_years").update({ is_active: true }).eq("id", id);
        if (e2) { showAlert($("yearFormMsg"), "Supabase güncelleme hatası: " + e2.message); return; }

        showAlert($("yearFormMsg"), `"${target?.name || id}" aktif yapıldı.`, true);
        await loadAcademicYears();
      });
    });

    tbody.querySelectorAll("[data-yr-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const target = state.academicYears.find((y) => y.id === btn.dataset.yrDel);
        if (!target || target.is_active) {
          showAlert($("yearFormMsg"), "Aktif eğitim öğretim yılı silinemez.");
          return;
        }
        if (!(await customConfirm(`"${target.name}" eğitim öğretim yılı silinecek. Emin misiniz?`))) {
          return;
        }
        hideAlert($("yearFormMsg"));

        const { error } = await supabase.from("academic_years").delete().eq("id", target.id);
        if (error) { showAlert($("yearFormMsg"), "Supabase silme hatası: " + error.message); return; }

        showAlert($("yearFormMsg"), `"${target.name}" silindi.`, true);
        await loadAcademicYears();
        await loadExams();
      });
    });
  }
}

export function initAcademicYears() {
  $("createYearForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert($("yearFormMsg"));
    if (state.currentProfile?.role !== "super") return;

    const name = $("newYearName").value.trim();
    const isActive = $("newYearActive").checked;
    $("btnCreateYear").disabled = true;
    try {
      const res = await saveAcademicYearDirect(name, isActive);
      if (!res.ok) { showAlert($("yearFormMsg"), res.message); return; }
      $("newYearName").value = "";
      $("newYearActive").checked = false;
      showAlert($("yearFormMsg"), `"${name}" eğitim öğretim yılı Supabase'e kaydedildi.`, true);
      await loadAcademicYears();
    } finally {
      $("btnCreateYear").disabled = false;
    }
  });

  $("btnRefreshYears")?.addEventListener("click", loadAcademicYears);
}
