// Cevap anahtarı düzenleme
import { AYT_SUBJECTS, TYT_SUBJECTS } from "../../constants/subjects.js";
import { customConfirm } from "../../lib/confirm.js";
import { $, escapeHtml, hideAlert, showAlert } from "../../lib/dom.js";
import { supabase } from "../../lib/supabase.js";
import { state } from "../../state.js";

export function buildDefaultKeyRows(examType) {
  const subjects = String(examType || "TYT").toUpperCase() === "AYT" ? AYT_SUBJECTS : TYT_SUBJECTS;
  const opts = ["A", "B", "C", "D", "E"];
  const rows = [];
  let qNo = 1;
  subjects.forEach((s) => {
    for (let i = 1; i <= s.max; i++) {
      const colName = `${s.label} ${i}`;
      const ansA = opts[(qNo - 1) % 5];
      const matchA = i < s.max ? `${s.label} ${i + 1}` : `${s.label} 1`;
      rows.push({
        q_no: qNo,
        ders: s.label,
        col_name: colName,
        ans_a: ansA,
        match_a: matchA,
        ans_b: "",
        kazanim: ""
      });
      qNo++;
    }
  });
  return rows;
}

export function syncAnswerKeyExamDropdown() {
  const sel = $("answerKeyExamSelect");
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML =
    `<option value="">Sınav seçin...</option>` +
    state.exams.map((ex) => {
      const eName = ex.sinav_adi || ex.name || "-";
      const eType = ex.tur || ex.sinav_turu || ex.exam_type || "TYT";
      return `<option value="${escapeHtml(ex.id)}">${escapeHtml(eName)} (${escapeHtml(eType)})</option>`;
    }).join("");
  if (prev && state.exams.some((ex) => String(ex.id) === String(prev))) {
    sel.value = prev;
  } else if (state.exams.length) {
    sel.value = String(state.exams[0].id);
  }
}

export function renderAnswerKeyTable() {
  const tbody = $("answerKeyBody");
  if (!tbody) return;
  const isSuper = state.currentProfile?.role === "super";

  if (!state.currentAnswerKeyRows.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-6 px-3.5 text-center text-xs" style="color: var(--muted);">Bu sınav için Supabase'de kayıtlı cevap anahtarı bulunmuyor.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.currentAnswerKeyRows.map((r, idx) => `
    <tr class="hover:bg-sky-500/5 transition">
      <td class="py-1.5 px-3.5 font-mono text-xs">${r.q_no}</td>
      <td class="py-1.5 px-3.5 text-xs">${escapeHtml(r.ders)}</td>
      <td class="py-1.5 px-3.5 font-mono text-xs">${escapeHtml(r.col_name)}</td>
      <td class="py-1.5 px-3.5">
        ${isSuper
          ? `<input type="text" maxlength="1" data-ak-idx="${idx}" data-ak-field="ans_a" value="${escapeHtml(r.ans_a || "")}" class="field w-14 rounded-lg px-2 py-1 text-center font-mono uppercase text-xs" />`
          : `<span class="inline-block min-w-[2rem] text-center font-mono font-semibold text-xs">${escapeHtml(r.ans_a || "-")}</span>`}
      </td>
      <td class="py-1.5 px-3.5">
        ${isSuper
          ? `<input type="text" data-ak-idx="${idx}" data-ak-field="match_a" value="${escapeHtml(r.match_a || "")}" class="field w-44 rounded-lg px-2 py-1 font-mono text-xs" />`
          : `<span class="font-mono text-xs">${escapeHtml(r.match_a || "-")}</span>`}
      </td>
      <td class="py-1.5 px-3.5">
        ${isSuper
          ? `<input type="text" maxlength="1" data-ak-idx="${idx}" data-ak-field="ans_b" value="${escapeHtml(r.ans_b || "")}" class="field w-14 rounded-lg px-2 py-1 text-center font-mono uppercase text-xs" />`
          : `<span class="inline-block min-w-[2rem] text-center font-mono font-semibold text-xs">${escapeHtml(r.ans_b || "-")}</span>`}
      </td>
      <td class="py-1.5 px-3.5">
        ${isSuper
          ? `<input type="text" data-ak-idx="${idx}" data-ak-field="kazanim" value="${escapeHtml(r.kazanim || "")}" placeholder="Kazanım girin..." class="field w-64 rounded-lg px-2 py-1 text-xs" />`
          : `<span class="text-xs">${escapeHtml(r.kazanim || "-")}</span>`}
      </td>
    </tr>
  `).join("");

  if (isSuper) {
    tbody.querySelectorAll("[data-ak-idx]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const i = Number(inp.dataset.akIdx);
        const f = inp.dataset.akField;
        if (!state.currentAnswerKeyRows[i]) return;
        state.currentAnswerKeyRows[i][f] = (f === "match_a" || f === "kazanim") ? inp.value : inp.value.toUpperCase();
      });
    });
  }
}

export async function loadAnswerKeyForExamId(examId) {
  if (!examId) {
    state.currentAnswerKeyRows = [];
    renderAnswerKeyTable();
    return null;
  }

  const { data, error } = await supabase
    .from("exam_answer_keys")
    .select("rows_json")
    .eq("exam_id", String(examId))
    .maybeSingle();

  if (error) {
    showAlert($("answerKeyMsg"), "Supabase cevap anahtarı okuma hatası: " + error.message);
    state.currentAnswerKeyRows = [];
    renderAnswerKeyTable();
    return null;
  }

  if (Array.isArray(data?.rows_json) && data.rows_json.length) {
    state.currentAnswerKeyRows = data.rows_json;
    renderAnswerKeyTable();
    return state.currentAnswerKeyRows;
  }

  state.currentAnswerKeyRows = [];
  renderAnswerKeyTable();
  return null;
}

export async function loadAnswerKeyForSelectedExam() {
  hideAlert($("answerKeyMsg"));
  const examId = $("answerKeyExamSelect")?.value || "";
  await loadAnswerKeyForExamId(examId);
}

export function initAnswerKey() {
  $("answerKeyExamSelect")?.addEventListener("change", loadAnswerKeyForSelectedExam);

  $("btnGenerateBFromA")?.addEventListener("click", () => {
    if (!state.currentAnswerKeyRows.length) return;
    const mapA = new Map();
    state.currentAnswerKeyRows.forEach((r) => {
      mapA.set(String(r.col_name || "").trim(), String(r.ans_a || "").trim().toUpperCase());
      mapA.set(String(r.q_no || "").trim(), String(r.ans_a || "").trim().toUpperCase());
    });
    state.currentAnswerKeyRows = state.currentAnswerKeyRows.map((r) => {
      const ref = String(r.match_a || "").trim();
      const ansB = (ref && mapA.get(ref)) || String(r.ans_a || "").trim().toUpperCase();
      return { ...r, ans_b: ansB };
    });
    renderAnswerKeyTable();
    showAlert($("answerKeyMsg"), "B kitapçığı cevapları A grubu karşılıklarına göre üretildi.", true);
  });

  $("btnSaveAnswerKey")?.addEventListener("click", async () => {
    hideAlert($("answerKeyMsg"));
    if (state.currentProfile?.role !== "super") return;
    const examId = $("answerKeyExamSelect")?.value;
    if (!examId) {
      showAlert($("answerKeyMsg"), "Lütfen önce bir sınav seçin.");
      return;
    }

    $("btnSaveAnswerKey").disabled = true;
    try {
      const { error } = await supabase
        .from("exam_answer_keys")
        .upsert(
          { exam_id: String(examId), rows_json: state.currentAnswerKeyRows, updated_at: new Date().toISOString() },
          { onConflict: "exam_id" }
        );

      if (error) {
        showAlert($("answerKeyMsg"), `Supabase kayıt hatası (exam_answer_keys): ${error.message}`);
        return;
      }
      showAlert($("answerKeyMsg"), "Cevap anahtarı Supabase'e kaydedildi.", true);
    } finally {
      $("btnSaveAnswerKey").disabled = false;
    }
  });

  $("btnDeleteAnswerKey")?.addEventListener("click", async () => {
    hideAlert($("answerKeyMsg"));
    if (state.currentProfile?.role !== "super") return;
    const examId = $("answerKeyExamSelect")?.value;
    if (!examId) {
      showAlert($("answerKeyMsg"), "Lütfen önce bir sınav seçin.");
      return;
    }
    const exam = state.exams.find((x) => String(x.id) === String(examId));
    const examName = exam ? (exam.sinav_adi || exam.name || "Seçili sınav") : "Seçili sınav";
    if (!(await customConfirm(`"${examName}" sınavına ait cevap anahtarı Supabase'den silinecek. Emin misiniz?`))) {
      return;
    }

    $("btnDeleteAnswerKey").disabled = true;
    try {
      const { error } = await supabase
        .from("exam_answer_keys")
        .delete()
        .eq("exam_id", String(examId));

      if (error) {
        showAlert($("answerKeyMsg"), `Supabase silme hatası (exam_answer_keys): ${error.message}`);
        return;
      }
      state.currentAnswerKeyRows = [];
      renderAnswerKeyTable();
      showAlert($("answerKeyMsg"), "Cevap anahtarı Supabase'den silindi.", true);
    } finally {
      $("btnDeleteAnswerKey").disabled = false;
    }
  });
}
