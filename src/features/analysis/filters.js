// Analiz filtreleri
import { renderAnalysis } from "./render.js";
import { $, escapeHtml } from "../../lib/dom.js";
import { parseSinifSube } from "../../lib/utils.js";
import { state } from "../../state.js";

export function getSchoolFilterKey(r) {
  return `${String(r.kurum_kodu || "").trim()}__${String(r.okul_adi || r.kurum_kodu || "-").trim()}`;
}

export function syncAnalysisDropdowns() {
  const yearSel = $("analysisYearFilter");
  const examSel = $("analysisExamFilter");
  if (yearSel) {
    const prevYr = yearSel.value || "all";
    yearSel.innerHTML =
      `<option value="all">Tüm Yıllar</option>` +
      state.academicYears.map((y) => `<option value="${escapeHtml(y.id)}">${escapeHtml(y.name)}${y.is_active ? " (Aktif)" : ""}</option>`).join("");
    yearSel.value = prevYr === "all" || state.academicYears.some((y) => String(y.id) === String(prevYr)) ? prevYr : "all";
  }

  const selectedYrId = yearSel?.value || "all";
  const selectedYrObj = selectedYrId !== "all" ? state.academicYears.find((y) => String(y.id) === String(selectedYrId)) : null;
  const filteredExams = selectedYrId === "all"
    ? state.exams
    : state.exams.filter((ex) => {
        const idMatch = ex.academic_year_id != null && String(ex.academic_year_id) === String(selectedYrId);
        const nameMatch = Boolean(selectedYrObj && ex.akademik_yil && String(ex.akademik_yil) === String(selectedYrObj.name));
        return idMatch || nameMatch;
      });

  if (examSel) {
    const prevEx = examSel.value || "all";
    examSel.innerHTML =
      `<option value="all">Tüm Sınavlar</option>` +
      filteredExams.map((ex) => {
        const eName = ex.sinav_adi || ex.name || "-";
        const eType = ex.tur || ex.sinav_turu || ex.exam_type || "";
        return `<option value="${escapeHtml(ex.id)}">${escapeHtml(eName)}${eType ? ` (${escapeHtml(eType)})` : ""}</option>`;
      }).join("");
    examSel.value = prevEx === "all" || filteredExams.some((ex) => String(ex.id) === String(prevEx)) ? prevEx : "all";
  }

  syncLocationFilterDropdowns();
}

export function getRowClassParts(r) {
  return parseSinifSube(r?.sinif, r?.sube);
}

export function syncLocationFilterDropdowns() {
  const citySel = $("analysisCityFilter");
  const distSel = $("analysisDistrictFilter");
  const schoolSel = $("analysisSchoolFilter");
  const classSel = $("analysisClassFilter");
  const sectionSel = $("analysisSectionFilter");
  if (!citySel || !distSel || !schoolSel) return;

  const cities = [...new Set(state.analysisRawRows.map((r) => String(r.il || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr"));
  const prevCity = citySel.value || "all";
  citySel.innerHTML = `<option value="all">Tüm İller</option>` + cities.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  if (state.currentProfile?.role === "il" && state.currentProfile.il && cities.includes(state.currentProfile.il)) {
    citySel.value = state.currentProfile.il;
    citySel.disabled = true;
  } else {
    citySel.disabled = false;
    citySel.value = prevCity === "all" || cities.includes(prevCity) ? prevCity : "all";
  }

  const activeCity = citySel.value;
  const distRows = activeCity === "all"
    ? state.analysisRawRows
    : state.analysisRawRows.filter((r) => String(r.il || "").trim() === activeCity);
  const districts = [...new Set(distRows.map((r) => String(r.ilce || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr"));
  const prevDist = distSel.value || "all";
  distSel.innerHTML = `<option value="all">Tüm İlçeler</option>` + districts.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join("");
  if (state.currentProfile?.role === "ilce" && state.currentProfile.ilce && districts.includes(state.currentProfile.ilce)) {
    distSel.value = state.currentProfile.ilce;
    distSel.disabled = true;
  } else {
    distSel.disabled = false;
    distSel.value = prevDist === "all" || districts.includes(prevDist) ? prevDist : "all";
  }

  const activeDist = distSel.value;
  const schoolRows = distRows.filter((r) => activeDist === "all" || String(r.ilce || "").trim() === activeDist);
  const schoolMap = new Map();
  schoolRows.forEach((r) => {
    const key = getSchoolFilterKey(r);
    const label = String(r.okul_adi || r.kurum_kodu || "-").trim();
    if (!schoolMap.has(key)) schoolMap.set(key, label);
  });
  const schools = [...schoolMap.entries()].sort((a, b) => a[1].localeCompare(b[1], "tr"));
  const prevSchool = schoolSel.value || "all";
  schoolSel.innerHTML = `<option value="all">Tüm Okullar</option>` + schools.map(([k, lbl]) => `<option value="${escapeHtml(k)}">${escapeHtml(lbl)}</option>`).join("");
  if (state.currentProfile?.role === "okul" && state.currentProfile.kurum_kodu) {
    const matched = schools.find(([k]) => k.startsWith(`${String(state.currentProfile.kurum_kodu).trim()}__`));
    if (matched) {
      schoolSel.value = matched[0];
      schoolSel.disabled = true;
    } else {
      schoolSel.disabled = false;
      schoolSel.value = prevSchool === "all" || schoolMap.has(prevSchool) ? prevSchool : "all";
    }
  } else {
    schoolSel.disabled = false;
    schoolSel.value = prevSchool === "all" || schoolMap.has(prevSchool) ? prevSchool : "all";
  }

  const activeSchool = schoolSel.value;
  const classRows = schoolRows.filter((r) => activeSchool === "all" || getSchoolFilterKey(r) === activeSchool);
  if (classSel) {
    const classes = [...new Set(
      classRows.map((r) => String(getRowClassParts(r).sinif || "").trim()).filter(Boolean)
    )].sort((a, b) => (Number(a) || 999) - (Number(b) || 999) || a.localeCompare(b, "tr"));
    const prevClass = classSel.value || "all";
    classSel.innerHTML = `<option value="all">Tüm Sınıflar</option>` + classes.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}. Sınıf</option>`).join("");
    classSel.value = prevClass === "all" || classes.includes(prevClass) ? prevClass : "all";
  }

  const activeClass = classSel?.value || "all";
  if (sectionSel) {
    const sectionRows = classRows.filter((r) => activeClass === "all" || String(getRowClassParts(r).sinif || "").trim() === activeClass);
    const sections = [...new Set(
      sectionRows.map((r) => String(getRowClassParts(r).sube || "").trim().toUpperCase()).filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, "tr"));
    const prevSection = sectionSel.value || "all";
    sectionSel.innerHTML = `<option value="all">Tüm Şubeler</option>` + sections.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)} Şubesi</option>`).join("");
    sectionSel.value = prevSection === "all" || sections.includes(prevSection) ? prevSection : "all";
  }
}

export function applyAnalysisFilters() {
  const cityVal = $("analysisCityFilter")?.value || "all";
  const distVal = $("analysisDistrictFilter")?.value || "all";
  const schoolVal = $("analysisSchoolFilter")?.value || "all";
  const classVal = $("analysisClassFilter")?.value || "all";
  const sectionVal = $("analysisSectionFilter")?.value || "all";

  state.analysisRows = state.analysisRawRows.filter((r) => {
    if (cityVal !== "all" && String(r.il || "").trim() !== cityVal) return false;
    if (distVal !== "all" && String(r.ilce || "").trim() !== distVal) return false;
    if (schoolVal !== "all" && getSchoolFilterKey(r) !== schoolVal) return false;
    const parts = getRowClassParts(r);
    if (classVal !== "all" && String(parts.sinif || "").trim() !== classVal) return false;
    if (sectionVal !== "all" && String(parts.sube || "").trim().toUpperCase() !== sectionVal) return false;
    return true;
  });
  renderAnalysis();
}
