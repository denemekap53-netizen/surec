// Excel sütun başlığı eşleştirme
import { normalizeSlug } from "../../lib/utils.js";

export function buildSubjectKeys(subject, suffixList) {
  const bases = [subject.label, subject.key, ...(subject.aliases || [])];
  const keys = [];
  bases.forEach((b) => {
    suffixList.forEach((sf) => {
      keys.push(`${b} ${sf}`, `${b}_${sf}`, `${b}-${sf}`, `${b}${sf}`, `${b}.${sf}`);
    });
  });
  return keys;
}

export function getField(row, keys) {
  const normalizedKeys = keys.map((k) => normalizeSlug(k));
  const rowEntries = Object.keys(row).map((rk) => ({
    raw: rk,
    norm: normalizeSlug(rk),
    val: row[rk]
  }));

  for (const nk of normalizedKeys) {
    const hit = rowEntries.find((e) => e.norm === nk && e.val !== "" && e.val != null);
    if (hit) return hit.val;
  }

  for (const nk of normalizedKeys) {
    if (nk.length < 3) continue;
    const hit = rowEntries.find((e) => e.norm.includes(nk) && e.val !== "" && e.val != null);
    if (hit) return hit.val;
  }

  return "";
}
