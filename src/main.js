// Uygulama girişi: görünümleri yerleştirir, modülleri başlatır, oturumu geri yükler
import { isConfigured } from "./config.js";
import { initAcademicYears } from "./features/academic-years.js";
import { initAnalysis } from "./features/analysis/index.js";
import { initAnalysisPrint } from "./features/analysis/print.js";
import { initReportCard } from "./features/analysis/report-card.js";
import { initAnswerKey } from "./features/answer-key/index.js";
import { initAnswerKeyPrint } from "./features/answer-key/print.js";
import { initAuth, restoreSession } from "./features/auth.js";
import { initExams } from "./features/exams.js";
import { initNavigation } from "./features/navigation.js";
import { initResults } from "./features/results/index.js";
import { initResultTemplate } from "./features/results/template.js";
import { initResultUpload } from "./features/results/upload.js";
import { initUsers } from "./features/users.js";
import { $, showAlert } from "./lib/dom.js";
import { initTheme } from "./lib/theme.js";
import { mountViews } from "./views/index.js";

mountViews($("app"));
initTheme();

if (isConfigured) {
  initNavigation();
  initAuth();
  initAcademicYears();
  initExams();
  initAnswerKey();
  initAnswerKeyPrint();
  initResults();
  initResultTemplate();
  initResultUpload();
  initUsers();
  initAnalysis();
  initAnalysisPrint();
  initReportCard();
  restoreSession();
} else {
  $("btnLogin").disabled = true;
  showAlert(
    $("loginMsg"),
    "Supabase ayarları eksik: VITE_SUPABASE_URL ve VITE_SUPABASE_PUBLISHABLE_KEY ortam değişkenlerini tanımlayıp siteyi yeniden derleyin."
  );
}
