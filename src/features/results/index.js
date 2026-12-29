// Sonuç listesi ve özetler
import { getAcademicYearNameById, getActiveAcademicYear } from "../academic-years.js";
import { customConfirm } from "../../lib/confirm.js";
import { $, escapeHtml, hideAlert, showAlert } from "../../lib/dom.js";
import { calculateTytScore, getResultsTableName } from "../../lib/scoring.js";
import { supabase } from "../../lib/supabase.js";
import { toNum } from "../../lib/utils.js";
import { state } from "../../state.js";

const getRowDisplayScore = (r) => {
  const isTyt =
    String(r.sinav_turu || "").toUpperCase() === "TYT" ||
    (!r.sinav_turu && r.ders_detay && typeof r.ders_detay === "object" && "Türkçe" in r.ders_detay);
  return toNum(isTyt ? calculateTytScore(r.ders_detay, r.toplam_net) : (r.puan ?? r.toplam_net));
};

export function syncExamResultDropdowns() {
  const activeYear = getActiveAcademicYear();
  const uploadYearSel = $("resultUploadYearSelect");
  if (uploadYearSel) {
    const prevYear = uploadYearSel.value;
    uploadYearSel.innerHTML =
      `<option value="">Yıl seçin...</option>` +
      state.academicYears.map((y) => `<option value="${escapeHtml(y.id)}">${escapeHtml(y.name)}${y.is_active ? " (Aktif)" : ""}</option>`).join("");
    if (prevYear && state.academicYears.some((y) => String(y.id) === String(prevYear))) uploadYearSel.value = prevYear;
    else if (activeYear) uploadYearSel.value = activeYear.id;
  }

  const selectedYearId = uploadYearSel?.value || "";
  const selectedYearObj = selectedYearId ? state.academicYears.find((y) => String(y.id) === String(selectedYearId)) : null;

  const filteredUploadExams = selectedYearId
    ? state.exams.filter((ex) => {
        const idMatch = ex.academic_year_id != null && String(ex.academic_year_id) === String(selectedYearId);
        const nameMatch = Boolean(selectedYearObj && ex.akademik_yil && String(ex.akademik_yil) === String(selectedYearObj.name));
        return idMatch || nameMatch;
      })
    : [];

  const buildOpts = (list) => list.map((ex) => {
    const eName = ex.sinav_adi || ex.name || "-";
    const eType = ex.tur || ex.sinav_turu || ex.exam_type || "";
    const yr = getAcademicYearNameById(ex.academic_year_id, ex.akademik_yil);
    return `<option value="${escapeHtml(ex.id)}">${escapeHtml(eName)}${eType ? ` (${escapeHtml(eType)})` : ""}${yr !== "-" ? ` · ${escapeHtml(yr)}` : ""}</option>`;
  }).join("");

  const uploadSel = $("resultUploadExamSelect");
  if (uploadSel) {
    const prev = uploadSel.value;
    if (!selectedYearId) {
      uploadSel.innerHTML = `<option value="">Önce akademik yıl seçin</option>`;
      uploadSel.disabled = true;
    } else if (!filteredUploadExams.length) {
      uploadSel.innerHTML = `<option value="">Bu yılda sınav bulunamadı</option>`;
      uploadSel.disabled = true;
    } else {
      uploadSel.innerHTML = buildOpts(filteredUploadExams);
      uploadSel.disabled = false;
      if (prev && filteredUploadExams.some((ex) => String(ex.id) === String(prev))) uploadSel.value = prev;
    }
  }

  const filterSel = $("resultFilterExamSelect");
  if (filterSel) {
    const prev = filterSel.value || "all";
    filterSel.innerHTML = `<option value="all">Tüm Sınavlar</option>` + buildOpts(state.exams);
    filterSel.value = prev === "all" || state.exams.some((ex) => String(ex.id) === String(prev)) ? prev : "all";
  }

  const fileInput = $("excelFileInput");
  if (fileInput) fileInput.disabled = !uploadSel?.value || uploadSel.disabled;
}

export async function loadResults() {
  if (!state.currentProfile) return;

  const filterExam = $("resultFilterExamSelect")?.value;
  const selectedExam = filterExam && filterExam !== "all" ? state.exams.find((x) => String(x.id) === String(filterExam)) : null;

  const tablesToQuery = selectedExam
    ? [getResultsTableName(selectedExam.tur || selectedExam.sinav_turu || selectedExam.exam_type)]
    : ["tyt_results", "ayt_results"];

  const applyFilters = (tableName) => {
    let q = supabase.from(tableName).select("*");
    if (filterExam && filterExam !== "all") q = q.eq("exam_id", filterExam);
    if (state.currentProfile.role === "il" && state.currentProfile.il) q = q.eq("il", state.currentProfile.il);
    if (state.currentProfile.role === "ilce" && state.currentProfile.ilce) q = q.eq("ilce", state.currentProfile.ilce);
    if (state.currentProfile.role === "okul" && state.currentProfile.kurum_kodu) q = q.eq("kurum_kodu", state.currentProfile.kurum_kodu);
    if (state.currentProfile.role === "ogrenci") {
      q = q.eq("kurum_kodu", state.currentProfile.kurum_kodu || "").eq("ogrenci_no", state.currentProfile.ogrenci_no || "");
    }
    return q;
  };

  const responses = await Promise.all(tablesToQuery.map((t) => applyFilters(t)));
  const combined = [];
  const errors = [];
  responses.forEach((res) => {
    if (res.error) errors.push(res.error.message);
    else if (Array.isArray(res.data)) combined.push(...res.data);
  });
  if (errors.length) showAlert($("resultMsg"), "Supabase okuma hatası: " + errors.join(" | "));
  state.examResults = combined.sort((a, b) => getRowDisplayScore(b) - getRowDisplayScore(a));
  renderResults();
}

export function renderResults() {
  const n = state.examResults.length;
  const sumD = state.examResults.reduce((acc, r) => acc + toNum(r.toplam_dogru), 0);
  const sumY = state.examResults.reduce((acc, r) => acc + toNum(r.toplam_yanlis), 0);
  const sumNet = state.examResults.reduce((acc, r) => acc + toNum(r.toplam_net), 0);
  const sumP = state.examResults.reduce((acc, r) => acc + getRowDisplayScore(r), 0);

  if ($("statCount")) $("statCount").textContent = String(n);
  if ($("statAvgDogru")) $("statAvgDogru").textContent = n ? (sumD / n).toFixed(2) : "0.00";
  if ($("statAvgYanlis")) $("statAvgYanlis").textContent = n ? (sumY / n).toFixed(2) : "0.00";
  if ($("statAvgNet")) $("statAvgNet").textContent = n ? (sumNet / n).toFixed(2) : "0.00";
  if ($("statAvgPuan")) $("statAvgPuan").textContent = n ? (sumP / n).toFixed(2) : "0.00";

  const tbody = $("resultsBody");
  if (!tbody) return;

  if (!n) {
    tbody.innerHTML = `<tr><td colspan="9" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Sonuç kaydı bulunamadı.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.examResults.map((r, i) => {
    const puanVal = getRowDisplayScore(r);
    return `
      <tr class="hover:bg-sky-500/5 transition">
        <td class="py-2 px-3.5 font-mono font-bold">${i + 1}</td>
        <td class="py-2 px-3.5">
          <div class="font-medium">${escapeHtml(r.ad_soyad || "-")}</div>
          <div class="text-[11px] font-mono" style="color: var(--muted);">No: ${escapeHtml(r.ogrenci_no || "-")}</div>
        </td>
        <td class="py-2 px-3.5">
          <div>${escapeHtml(r.okul_adi || "-")}</div>
          <div class="text-[11px] font-mono" style="color: var(--muted);">Kod: ${escapeHtml(r.kurum_kodu || "-")}</div>
        </td>
        <td class="py-2 px-3.5 text-xs">${escapeHtml([r.il, r.ilce].filter(Boolean).join(" / ") || "-")}</td>
        <td class="py-2 px-3.5 font-mono text-xs">${escapeHtml(r.sinif || "-")}</td>
        <td class="py-2 px-3.5 font-mono text-xs">${toNum(r.toplam_dogru)}</td>
        <td class="py-2 px-3.5 font-mono text-xs">${toNum(r.toplam_yanlis)}</td>
        <td class="py-2 px-3.5 font-mono font-semibold text-sky-400">${toNum(r.toplam_net).toFixed(2)}</td>
        <td class="py-2 px-3.5 font-mono font-semibold">${puanVal.toFixed(2)}</td>
      </tr>
    `;
  }).join("");
}

export function initResults() {
  $("resultUploadYearSelect")?.addEventListener("change", syncExamResultDropdowns);
  $("resultUploadExamSelect")?.addEventListener("change", () => {
    const fileInput = $("excelFileInput");
    if (fileInput) fileInput.disabled = !$("resultUploadExamSelect")?.value;
  });

  $("resultFilterExamSelect")?.addEventListener("change", loadResults);
  $("btnRefreshResults")?.addEventListener("click", loadResults);

  $("btnDeleteExamResults")?.addEventListener("click", async () => {
    if (state.currentProfile?.role !== "super") return;
    hideAlert($("resultMsg"));
    const examId = $("resultFilterExamSelect")?.value;
    if (!examId || examId === "all") {
      showAlert($("resultMsg"), "Silmek için önce belirli bir sınav seçin.");
      return;
    }
    const exam = state.exams.find((x) => String(x.id) === String(examId));
    const examName = exam?.sinav_adi || exam?.name || "Seçili sınav";
    if (!(await customConfirm(`"${examName}" sınavına ait tüm öğrenci sonuçları silinecek. Emin misiniz?`))) {
      return;
    }
    const targetTable = getResultsTableName(exam?.tur || exam?.sinav_turu || exam?.exam_type);
    const { error } = await supabase.from(targetTable).delete().eq("exam_id", examId);
    if (error) { showAlert($("resultMsg"), `Supabase silme hatası (${targetTable}): ` + error.message); return; }
    showAlert($("resultMsg"), `Seçili sınavın sonuçları ${targetTable} tablosundan silindi.`, true);
    await loadResults();
  });
}
