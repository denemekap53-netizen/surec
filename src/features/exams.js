// Sınav tanımları
import { getAcademicYearNameById, getActiveAcademicYear } from "./academic-years.js";
import { loadAnalysis } from "./analysis/index.js";
import { buildDefaultKeyRows, loadAnswerKeyForExamId, syncAnswerKeyExamDropdown } from "./answer-key/index.js";
import { loadResults, syncExamResultDropdowns } from "./results/index.js";
import { customConfirm } from "../lib/confirm.js";
import { $, escapeHtml, hideAlert, showAlert } from "../lib/dom.js";
import { supabase } from "../lib/supabase.js";
import { formatDateTR } from "../lib/utils.js";
import { state } from "../state.js";

export function syncExamYearDropdowns() {
  const activeYear = getActiveAcademicYear();
  const createSel = $("examYearSelect");
  const filterSel = $("examYearFilter");

  if (createSel) {
    const prev = createSel.value;
    createSel.innerHTML = state.academicYears
      .map((y) => `<option value="${escapeHtml(y.id)}">${escapeHtml(y.name)}${y.is_active ? " (Aktif)" : ""}</option>`)
      .join("");
    if (prev && state.academicYears.some((y) => String(y.id) === String(prev))) createSel.value = prev;
    else if (activeYear) createSel.value = activeYear.id;
  }

  if (filterSel) {
    const prev = filterSel.value || "all";
    filterSel.innerHTML =
      `<option value="all">Tüm Yıllar</option>` +
      state.academicYears.map((y) => `<option value="${escapeHtml(y.id)}">${escapeHtml(y.name)}</option>`).join("");
    filterSel.value = prev === "all" || state.academicYears.some((y) => String(y.id) === String(prev)) ? prev : "all";
  }

  syncExamResultDropdowns();
  syncAnswerKeyExamDropdown();
}

export async function loadExams() {
  const { data, error } = await supabase.from("exams").select("*").order("id", { ascending: false });

  if (error) {
    showAlert($("examFormMsg"), "Supabase okuma hatası (exams): " + error.message);
    state.exams = [];
    if ($("sidebarExamsCount")) $("sidebarExamsCount").textContent = "0";
    if ($("resExamCount")) $("resExamCount").textContent = "0";
    syncExamResultDropdowns();
    syncAnswerKeyExamDropdown();
    renderExams();
    return;
  }

  state.exams = Array.isArray(data) ? data : [];
  if ($("sidebarExamsCount")) $("sidebarExamsCount").textContent = String(state.exams.length);
  if ($("resExamCount")) $("resExamCount").textContent = String(state.exams.length);
  syncExamResultDropdowns();
  syncAnswerKeyExamDropdown();
  renderExams();
}

export function renderExams() {
  const isSuper = state.currentProfile?.role === "super";
  if ($("createExamCard")) $("createExamCard").classList.toggle("hidden", !isSuper);
  if ($("examsActionHeader")) $("examsActionHeader").classList.toggle("hidden", !isSuper);

  const filterVal = $("examYearFilter")?.value || "all";
  const selectedYrObj = filterVal !== "all" ? state.academicYears.find((y) => String(y.id) === String(filterVal)) : null;

  const rows = filterVal === "all"
    ? state.exams
    : state.exams.filter((ex) => {
        const idMatch = ex.academic_year_id != null && String(ex.academic_year_id) === String(filterVal);
        const nameMatch = Boolean(selectedYrObj && ex.akademik_yil && String(ex.akademik_yil) === String(selectedYrObj.name));
        return idMatch || nameMatch;
      });

  if ($("examsCount")) {
    $("examsCount").textContent = filterVal === "all" ? `${rows.length} kayıt` : `${rows.length} / ${state.exams.length} kayıt`;
  }

  const tbody = $("examsBody");
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="${isSuper ? 5 : 4}" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Kayıtlı sınav bulunamadı.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map((ex) => {
    const eType = ex.tur || ex.sinav_turu || ex.exam_type || "TYT";
    const badge = eType === "TYT"
      ? `<span class="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-400 border border-sky-500/30">TYT</span>`
      : `<span class="rounded-full bg-violet-500/15 px-2.5 py-0.5 text-xs font-semibold text-violet-400 border border-violet-500/30">AYT</span>`;

    const actionCell = isSuper
      ? `<td class="py-2.5 px-3.5 text-right whitespace-nowrap">
          <button type="button" data-ex-del="${escapeHtml(ex.id)}" class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 transition cursor-pointer">Sil</button>
        </td>`
      : "";

    return `
      <tr class="hover:bg-sky-500/5 transition">
        <td class="py-2.5 px-3.5 font-medium">${escapeHtml(ex.sinav_adi || ex.name || "-")}</td>
        <td class="py-2.5 px-3.5">${badge}</td>
        <td class="py-2.5 px-3.5 font-mono text-xs">${escapeHtml(getAcademicYearNameById(ex.academic_year_id, ex.akademik_yil))}</td>
        <td class="py-2.5 px-3.5 font-mono text-xs">${escapeHtml(formatDateTR(ex.tarih || ex.sinav_tarihi || ex.exam_date))}</td>
        ${actionCell}
      </tr>
    `;
  }).join("");

  if (isSuper) {
    tbody.querySelectorAll("[data-ex-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.exDel;
        const targetExam = state.exams.find((x) => String(x.id) === String(id));
        const examName = targetExam ? (targetExam.sinav_adi || targetExam.name || "Seçili sınav") : "Seçili sınav";
        if (!(await customConfirm(`"${examName}" sınavı ile bu sınava ait tüm öğrenci sonuçları ve cevap anahtarı silinecek. Emin misiniz?`))) {
          return;
        }
        hideAlert($("examFormMsg"));

        const delPromises = [
          supabase.from("tyt_results").delete().eq("exam_id", String(id)),
          supabase.from("ayt_results").delete().eq("exam_id", String(id)),
          supabase.from("exam_answer_keys").delete().eq("exam_id", String(id))
        ];
        const [tytRes, aytRes, keyRes] = await Promise.all(delPromises);
        const subErrors = [];
        if (tytRes.error) subErrors.push("tyt_results: " + tytRes.error.message);
        if (aytRes.error) subErrors.push("ayt_results: " + aytRes.error.message);
        if (keyRes.error) subErrors.push("exam_answer_keys: " + keyRes.error.message);
        if (subErrors.length) {
          showAlert($("examFormMsg"), "İlişkili kayıt silme hatası: " + subErrors.join(" | "));
          return;
        }

        const { error } = await supabase.from("exams").delete().eq("id", id);
        if (error) { showAlert($("examFormMsg"), "Supabase silme hatası: " + error.message); return; }

        showAlert($("examFormMsg"), "Sınav, bu sınava ait öğrenci sonuçları ve cevap anahtarı silindi.", true);
        await loadExams();
        await loadResults();
        await loadAnalysis();
      });
    });
  }
}

export function initExams() {
  $("createExamForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert($("examFormMsg"));
    if (state.currentProfile?.role !== "super") return;

    const yearId = $("examYearSelect").value || null;
    const selectedYear = yearId ? state.academicYears.find((y) => String(y.id) === String(yearId)) : null;
    const yearName =
      selectedYear?.name ||
      $("examYearSelect").selectedOptions?.[0]?.textContent?.replace(/\s*\(.*?\)\s*$/, "").trim() ||
      getActiveAcademicYear()?.name ||
      null;

    const payload = {
      academic_year_id: yearId,
      akademik_yil: yearName,
      exam_type: $("examTypeSelect").value,
      tur: $("examTypeSelect").value,
      exam_date: $("examDateInput").value,
      name: $("examNameInput").value.trim(),
      sinav_adi: $("examNameInput").value.trim()
    };

    if (!payload.exam_date || !payload.name) {
      showAlert($("examFormMsg"), "Lütfen sınav tarihi ve adını doldurun.");
      return;
    }

    $("btnCreateExam").disabled = true;
    try {
      const { data: insertedExam, error } = await supabase
        .from("exams")
        .insert(payload)
        .select("id, tur, exam_type")
        .single();
      if (error) { showAlert($("examFormMsg"), "Supabase kayıt hatası: " + error.message); return; }

      let keyWarning = "";
      if (insertedExam?.id != null) {
        const examType = String(insertedExam.tur || insertedExam.sinav_turu || insertedExam.exam_type || payload.tur || "TYT").toUpperCase();
        const defaultKeyRows = buildDefaultKeyRows(examType);
        const { error: keyErr } = await supabase
          .from("exam_answer_keys")
          .upsert(
            { exam_id: String(insertedExam.id), rows_json: defaultKeyRows, updated_at: new Date().toISOString() },
            { onConflict: "exam_id" }
          );
        if (keyErr) {
          keyWarning = ` (Ancak cevap anahtarı yüklenemedi: ${keyErr.message})`;
        }
      }

      $("examNameInput").value = "";
      showAlert(
        $("examFormMsg"),
        keyWarning
          ? `Sınav kaydedildi${keyWarning}.`
          : "Sınav ve varsayılan cevap anahtarı Supabase'e kaydedildi.",
        !keyWarning
      );
      await loadExams();
      if (insertedExam?.id != null && $("answerKeyExamSelect")) {
        $("answerKeyExamSelect").value = String(insertedExam.id);
        await loadAnswerKeyForExamId(String(insertedExam.id));
      }
    } finally {
      $("btnCreateExam").disabled = false;
    }
  });

  $("examYearFilter")?.addEventListener("change", renderExams);
  $("btnRefreshExams")?.addEventListener("click", loadExams);
}
