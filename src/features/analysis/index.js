// Analiz verisini yükleme
import { applyAnalysisFilters, syncAnalysisDropdowns, syncLocationFilterDropdowns } from "./filters.js";
import { $, hideAlert, showAlert } from "../../lib/dom.js";
import { getResultsTableName } from "../../lib/scoring.js";
import { supabase } from "../../lib/supabase.js";
import { state } from "../../state.js";

export async function loadAnalysis() {
  if (!state.currentProfile) return;
  hideAlert($("analysisMsg"));

  const examFilter = $("analysisExamFilter")?.value || "all";
  const selectedExam = examFilter !== "all" ? state.exams.find((x) => String(x.id) === String(examFilter)) : null;
  const tablesToQuery = selectedExam
    ? [getResultsTableName(selectedExam.tur || selectedExam.sinav_turu || selectedExam.exam_type)]
    : ["tyt_results", "ayt_results"];

  const applyScope = (tableName) => {
    let q = supabase.from(tableName).select("*");
    if (examFilter !== "all") q = q.eq("exam_id", examFilter);
    if (state.currentProfile.role === "il" && state.currentProfile.il) q = q.eq("il", state.currentProfile.il);
    if (state.currentProfile.role === "ilce" && state.currentProfile.ilce) q = q.eq("ilce", state.currentProfile.ilce);
    if (state.currentProfile.role === "okul" && state.currentProfile.kurum_kodu) q = q.eq("kurum_kodu", state.currentProfile.kurum_kodu);
    if (state.currentProfile.role === "ogrenci") {
      q = q.eq("kurum_kodu", state.currentProfile.kurum_kodu || "").eq("ogrenci_no", state.currentProfile.ogrenci_no || "");
    }
    return q;
  };

  const responses = await Promise.all(tablesToQuery.map((t) => applyScope(t)));
  const combined = [];
  const errors = [];
  responses.forEach((res) => {
    if (res.error) errors.push(res.error.message);
    else if (Array.isArray(res.data)) combined.push(...res.data);
  });
  if (errors.length) {
    showAlert($("analysisMsg"), "Supabase okuma hatası: " + errors.join(" | "));
  }

  const yearFilter = $("analysisYearFilter")?.value || "all";
  state.analysisRawRows = yearFilter === "all"
    ? combined
    : combined.filter((r) => String(r.academic_year_id || "") === String(yearFilter));

  syncLocationFilterDropdowns();
  applyAnalysisFilters();
}

export function initAnalysis() {
  $("analysisYearFilter")?.addEventListener("change", () => {
    syncAnalysisDropdowns();
    loadAnalysis();
  });
  $("analysisExamFilter")?.addEventListener("change", loadAnalysis);
  $("analysisCityFilter")?.addEventListener("change", () => {
    if ($("analysisDistrictFilter")) $("analysisDistrictFilter").value = "all";
    if ($("analysisSchoolFilter")) $("analysisSchoolFilter").value = "all";
    syncLocationFilterDropdowns();
    applyAnalysisFilters();
  });
  $("analysisDistrictFilter")?.addEventListener("change", () => {
    if ($("analysisSchoolFilter")) $("analysisSchoolFilter").value = "all";
    syncLocationFilterDropdowns();
    applyAnalysisFilters();
  });
  $("analysisSchoolFilter")?.addEventListener("change", () => {
    if ($("analysisClassFilter")) $("analysisClassFilter").value = "all";
    if ($("analysisSectionFilter")) $("analysisSectionFilter").value = "all";
    syncLocationFilterDropdowns();
    applyAnalysisFilters();
  });
  $("analysisClassFilter")?.addEventListener("change", () => {
    if ($("analysisSectionFilter")) $("analysisSectionFilter").value = "all";
    syncLocationFilterDropdowns();
    applyAnalysisFilters();
  });
  $("analysisSectionFilter")?.addEventListener("change", applyAnalysisFilters);
  $("btnRefreshAnalysis")?.addEventListener("click", loadAnalysis);
}
