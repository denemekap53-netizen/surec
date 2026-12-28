// Öğrenci karnesi yazdırma
import { customConfirm } from "../../lib/confirm.js";
import { $, escapeHtml, showAlert } from "../../lib/dom.js";
import { calculateTytScore } from "../../lib/scoring.js";
import { formatDateTR, toNum } from "../../lib/utils.js";
import { state } from "../../state.js";

export function printStudentReportCard(rows) {
  if (!Array.isArray(rows) || !rows.length) {
    showAlert($("analysisMsg"), "Yazdırılacak öğrenci karnesi bulunamadı.");
    return;
  }

  const examMap = new Map(state.exams.map((ex) => [String(ex.id), ex]));

  const getScore = (r) => {
    const exam = examMap.get(String(r.exam_id));
    const examType = String(r.sinav_turu || exam?.tur || exam?.sinav_turu || exam?.exam_type || "TYT").toUpperCase();
    const isTyt = examType === "TYT" || (!r.sinav_turu && r.ders_detay && typeof r.ders_detay === "object" && "Türkçe" in r.ders_detay);
    return toNum(isTyt ? calculateTytScore(r.ders_detay, r.toplam_net) : (r.puan ?? r.toplam_net));
  };

  const computeRank = (row, list, predicate) => {
    const pool = list.filter(predicate);
    if (!pool.length) return "-";
    const score = getScore(row);
    const rank = pool.filter((item) => getScore(item) > score).length + 1;
    return `${rank} / ${pool.length}`;
  };

  const rankPool = state.analysisRawRows.length ? state.analysisRawRows : rows;

  const pagesHtml = rows.map((r, pageIdx) => {
    const exam = examMap.get(String(r.exam_id));
    const examName = exam?.sinav_adi || exam?.name || "Deneme Sınavı";
    const examType = String(r.sinav_turu || exam?.tur || exam?.sinav_turu || exam?.exam_type || "TYT").toUpperCase();
    const examDate = formatDateTR(exam?.tarih || exam?.sinav_tarihi || exam?.exam_date);
    const puanVal = getScore(r);

    const ilRank = computeRank(r, rankPool, (x) => String(x.exam_id) === String(r.exam_id) && (!r.il || String(x.il || "") === String(r.il || "")));
    const ilceRank = computeRank(r, rankPool, (x) => String(x.exam_id) === String(r.exam_id) && String(x.ilce || "") === String(r.ilce || "") && (!r.il || String(x.il || "") === String(r.il || "")));
    const okulRank = computeRank(r, rankPool, (x) => String(x.exam_id) === String(r.exam_id) && String(x.kurum_kodu || "") === String(r.kurum_kodu || ""));

    const det = r.ders_detay && typeof r.ders_detay === "object" ? r.ders_detay : {};
    const entries = Object.entries(det);

    let sumD = 0, sumY = 0, sumB = 0, sumNet = 0;
    const subjectRowsHtml = entries.length
      ? entries.map(([ders, v]) => {
          const d = toNum(v?.d);
          const y = toNum(v?.y);
          const b = toNum(v?.b);
          const net = v?.net !== undefined && v?.net !== null && v?.net !== "" ? toNum(v.net) : (d - y / 4);
          sumD += d; sumY += y; sumB += b; sumNet += net;
          return `
            <tr>
              <td>${escapeHtml(ders)}</td>
              <td class="num">${d}</td>
              <td class="num">${y}</td>
              <td class="num">${b}</td>
              <td class="num bold">${net.toFixed(2).replace(".", ",")}</td>
            </tr>
          `;
        }).join("")
      : `<tr><td colspan="5" class="empty">Ders detayı bulunamadı.</td></tr>`;

    const totalD = entries.length ? sumD : toNum(r.toplam_dogru);
    const totalY = entries.length ? sumY : toNum(r.toplam_yanlis);
    const totalB = entries.length ? sumB : toNum(r.toplam_bos);
    const totalNet = entries.length ? sumNet : toNum(r.toplam_net);

    const kitapcik = String(r.kitapcik || r.kitapçık || "A").toUpperCase();
    const locLine = [r.il, r.ilce].filter(Boolean).join(" / ") + (r.kurum_kodu ? ` · ${r.kurum_kodu}` : "");

    const answersBlocksHtml = entries.length
      ? `<div class="answers-grid">${entries.map(([ders, v]) => {
          const qList = Array.isArray(v?.sorular) ? v.sorular : null;
          if (qList && qList.length) {
            const tiles = qList.map((q, i) => {
              const status = q.cancelled ? "cancelled" : (q.correct ? "correct" : (q.blank ? "blank" : "wrong"));
              const ans = q.answer || (q.blank ? "—" : "?");
              return `<div class="q-tile ${status}"><span class="q-no">${q.no || i + 1}</span><span class="q-ans">${escapeHtml(ans)}</span></div>`;
            }).join("");
            return `<div class="subj-block"><div class="subj-title">${escapeHtml(ders)}</div><div class="tiles">${tiles}</div></div>`;
          }
          const d = toNum(v?.d), y = toNum(v?.y), b = toNum(v?.b);
          return `
            <div class="subj-block compact">
              <div class="subj-title">${escapeHtml(ders)}</div>
              <div class="mini-stats">
                <span class="chip ok">D: ${d}</span>
                <span class="chip err">Y: ${y}</span>
                <span class="chip blk">B: ${b}</span>
              </div>
            </div>
          `;
        }).join("")}</div>`
      : `<div class="empty">Soru cevap detayı bulunamadı.</div>`;

    return `
      <section class="karne-sayfa">
        <div class="top-bar">
          <span class="doc-label">ÖĞRENCİ KARNESİ</span>
          <span class="page-no">${pageIdx + 1} / ${rows.length}</span>
        </div>

        <div class="school-title">${escapeHtml(r.okul_adi || "Okul Bilgisi")}</div>
        <div class="exam-meta">
          ${escapeHtml(locLine || "-")}<br/>
          ${escapeHtml(examName)} · ${escapeHtml(examDate)} · ${escapeHtml(examType)}
        </div>

        <div class="student-strip">
          <div><div class="lbl">AD SOYAD</div><div class="val">${escapeHtml(r.ad_soyad || "-")}</div></div>
          <div><div class="lbl">OKUL NO</div><div class="val">${escapeHtml(r.ogrenci_no || "-")}</div></div>
          <div><div class="lbl">SINIF / ŞUBE</div><div class="val">${escapeHtml(r.sinif || "-")}</div></div>
          <div><div class="lbl">KİTAPÇIK</div><div class="val">${escapeHtml(kitapcik)}</div></div>
        </div>

        <div class="mid-grid">
          <div class="card">
            <div class="card-title">DERS SONUÇLARI</div>
            <table>
              <thead>
                <tr>
                  <th>Ders</th>
                  <th class="num">D</th>
                  <th class="num">Y</th>
                  <th class="num">B</th>
                  <th class="num">Net</th>
                </tr>
              </thead>
              <tbody>${subjectRowsHtml}</tbody>
              <tfoot>
                <tr>
                  <td>Toplam</td>
                  <td class="num">${totalD}</td>
                  <td class="num">${totalY}</td>
                  <td class="num">${totalB}</td>
                  <td class="num">${totalNet.toFixed(2).replace(".", ",")}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div class="right-col">
            <div class="score-box">
              <div class="lbl">PUAN</div>
              <div class="score-num">${Math.round(puanVal)}</div>
              <div class="score-sub">Net ${totalNet.toFixed(1).replace(".", ",")}</div>
            </div>

            <div class="rank-box">
              <div class="lbl">SIRALAMA</div>
              <table class="rank-table">
                <thead>
                  <tr><th></th><th>İl</th><th>İlçe</th><th>Okul</th></tr>
                </thead>
                <tbody>
                  <tr>
                    <td class="muted">Sıra</td>
                    <td>${escapeHtml(ilRank)}</td>
                    <td>${escapeHtml(ilceRank)}</td>
                    <td>${escapeHtml(okulRank)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="answers-head">
          <div class="answers-title">Soru cevapları</div>
          <div class="legend">Yeşil doğru · kırmızı yanlış · mavi boş · gri iptal</div>
        </div>
        ${answersBlocksHtml}
      </section>
    `;
  }).join("");

  const win = window.open("", "_blank");
  if (!win) {
    showAlert($("analysisMsg"), "Yazdırma penceresi açılamadı. Tarayıcı pop-up engelleyicisini kontrol edin.");
    return;
  }

  win.document.write(`<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8" />
<title>Öğrenci Karnesi</title>
<style>
* { box-sizing: border-box; }
body { font-family: "Inter", Arial, sans-serif; color: #0f172a; margin: 0; padding: 16px; background: #fff; }
.karne-sayfa { max-width: 960px; margin: 0 auto 24px auto; page-break-after: always; break-after: page; }
.karne-sayfa:last-child { page-break-after: auto; break-after: auto; margin-bottom: 0; }
.top-bar { display: flex; justify-content: space-between; font-size: 11px; letter-spacing: 0.08em; color: #64748b; margin-bottom: 4px; }
.school-title { font-size: 20px; font-weight: 700; line-height: 1.25; }
.exam-meta { font-size: 12px; color: #475569; margin: 4px 0 12px 0; padding-bottom: 10px; border-bottom: 1px solid #cbd5e1; line-height: 1.45; }
.student-strip { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 12px; margin-bottom: 14px; }
.student-strip .lbl { font-size: 10px; letter-spacing: 0.06em; color: #64748b; }
.student-strip .val { font-size: 14px; font-weight: 700; margin-top: 2px; }
.mid-grid { display: grid; grid-template-columns: 1.55fr 1fr; gap: 14px; align-items: start; }
.card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; }
.card-title { font-size: 11px; letter-spacing: 0.07em; color: #475569; margin-bottom: 8px; font-weight: 600; }
table { width: 100%; border-collapse: collapse; font-size: 12px; }
th, td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; text-align: left; }
thead th { background: #eef3ee; color: #1e293b; font-weight: 600; }
tfoot td { background: #eef3ee; font-weight: 700; border-bottom: none; }
.num { text-align: right; font-variant-numeric: tabular-nums; }
.bold { font-weight: 700; }
.empty { text-align: center; color: #64748b; padding: 12px; }
.right-col { display: flex; flex-direction: column; gap: 12px; }
.score-box { background: #e8efe9; border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px 16px; }
.score-box .lbl { font-size: 11px; letter-spacing: 0.08em; color: #475569; font-weight: 600; }
.score-num { font-size: 38px; font-weight: 800; color: #0f291e; line-height: 1.1; margin-top: 4px; }
.score-sub { font-size: 13px; color: #334155; margin-top: 2px; }
.rank-box { background: #f4f7f4; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 12px; }
.rank-box .lbl { font-size: 11px; letter-spacing: 0.08em; color: #475569; font-weight: 600; margin-bottom: 6px; }
.rank-table th, .rank-table td { text-align: center; padding: 5px 4px; font-size: 11.5px; border: 1px solid #cbd5e1; }
.rank-table th { background: #e8efe9; }
.muted { color: #64748b; }
.answers-head { display: flex; justify-content: space-between; align-items: baseline; margin: 18px 0 10px 0; }
.answers-title { font-size: 14px; font-weight: 700; }
.legend { font-size: 11px; color: #64748b; }
.answers-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.subj-block.compact { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; }
.subj-title { font-size: 12px; font-weight: 700; margin-bottom: 6px; }
.mini-stats { display: flex; gap: 6px; flex-wrap: wrap; font-size: 11px; font-weight: 600; }
.chip { padding: 2px 7px; border-radius: 5px; }
.chip.ok { background: #dcfce7; color: #166534; }
.chip.err { background: #fee2e2; color: #991b1b; }
.chip.blk { background: #dbeafe; color: #1e40af; }
.tiles { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; }
.q-tile { border-radius: 4px; padding: 3px 2px; text-align: center; color: #fff; font-size: 10px; line-height: 1.15; }
.q-tile.correct { background: #15803d; }
.q-tile.wrong { background: #dc2626; }
.q-tile.blank { background: #0284c7; }
.q-tile.cancelled { background: #64748b; }
.q-no { display: block; font-size: 9px; opacity: 0.9; }
.q-ans { display: block; font-weight: 700; }
@media print {
  @page { size: A4 portrait; margin: 9mm; }
  body { padding: 0; }
  .karne-sayfa { max-width: none; margin: 0; }
  .q-tile, .chip, .score-box, .rank-box, thead th, tfoot td { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
</style>
</head>
<body>${pagesHtml}</body>
</html>`);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}

export function initReportCard() {
  $("btnPrintAnalysisStudentReportCard")?.addEventListener("click", async () => {
    if (!state.analysisRows.length) {
      showAlert($("analysisMsg"), "Yazdırılacak öğrenci karnesi bulunamadı.");
      return;
    }
    if (state.currentProfile?.role === "ogrenci" || state.analysisRows.length === 1) {
      printStudentReportCard(state.analysisRows);
      return;
    }
    if (!(await customConfirm(`${state.analysisRows.length} öğrenci için karne ayrı sayfalarda yazdırılsın mı?`))) {
      return;
    }
    printStudentReportCard(state.analysisRows);
  });
}
