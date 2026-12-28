// TYT puan hesabı ve sonuç tablosu seçimi
import { toNum } from "./utils.js";

export const TYT_SCORE_CONFIG = {
  baseScore: 147.47,
  weights: {
    "Türkçe": 2.841,
    "Temel Matematik": 2.877,
    "Tarih": 3.136,
    "Coğrafya": 3.136,
    "Felsefe": 3.136,
    "Din Kültürü ve Ahlak Bilgisi": 3.136,
    "Fizik": 3.128,
    "Kimya": 3.128,
    "Biyoloji": 3.128
  }
};

export function getResultsTableName(examType) {
  return String(examType || "TYT").toUpperCase() === "AYT" ? "ayt_results" : "tyt_results";
}

export function calculateTytScore(detail, fallbackTotalNet = 0) {
  let weightedSum = 0;
  let hasSubjectNet = false;

  if (detail && typeof detail === "object") {
    Object.entries(TYT_SCORE_CONFIG.weights).forEach(([label, coeff]) => {
      const entry = detail[label];
      if (entry && typeof entry === "object") {
        const net = entry.net !== undefined && entry.net !== null && entry.net !== ""
          ? toNum(entry.net)
          : toNum(entry.d) - toNum(entry.y) / 4;
        weightedSum += net * coeff;
        hasSubjectNet = true;
      }
    });
  }

  if (!hasSubjectNet) {
    weightedSum = toNum(fallbackTotalNet) * 3.0;
  }

  return Number((TYT_SCORE_CONFIG.baseScore + weightedSum).toFixed(2));
}
